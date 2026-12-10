import { Hono, type Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { z } from "zod";
import { DomainError, pgFailure } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { env } from "@noodle/core/env";
import { ROLE_HOME, ZALO_EMAIL_DOMAIN, staffByAuthUser } from "@noodle/core/staff";
import { valid } from "../http";
import { ZaloError, authorizeUrl, codeChallenge, exchangeCode, fetchProfile, randomToken, type ZaloProfile } from "../lib/zalo";
import { sessionClient, tokenClient } from "../session";
import { profile, tokens } from "./auth";

const PATH = "/api/v1/auth/zalo";
const COOKIE = "zalo_login";
const MOBILE_RETURN = "vinacook://auth";

type Client = "web" | "mobile";
type Flow = { state: string; verifier: string; client: Client };
/** pending: a Zalo account with no active staff row yet; failed: anything else (cancelled, expired, Zalo error). */
type Refusal = "pending" | "failed";

const callbackUrl = (c: Context) => `${new URL(c.req.url).origin}${PATH}/callback`;

function refuse(c: Context, client: Client, reason: Refusal) {
  return c.redirect(client === "mobile" ? `${MOBILE_RETURN}?error=${reason}` : `/login?zalo=${reason}`);
}

async function readFlow(c: Context): Promise<Flow | null> {
  const raw = await getSignedCookie(c, env.secretKey(), COOKIE);
  deleteCookie(c, COOKIE, { path: PATH });
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Flow;
  } catch {
    return null;
  }
}

const DEV_PROFILE: ZaloProfile = { id: "dev-local", name: "Zalo Dev (local)", avatarUrl: null };

/**
 * Zalo's /me refuses servers outside Vietnam (-501), which blocks local dev abroad. With ZALO_DEV_PROFILE=1 in
 * apps/api/.dev.vars and the app on localhost, that refusal yields one fixed stand-in profile so the rest of the flow runs.
 */
async function profileFor(c: Context, accessToken: string): Promise<ZaloProfile> {
  try {
    return await fetchProfile(accessToken);
  } catch (e) {
    const devStandIn = process.env.ZALO_DEV_PROFILE === "1" && new URL(c.req.url).hostname === "localhost";
    if (devStandIn && e instanceof ZaloError && Number(e.code) === -501) return DEV_PROFILE;
    throw e;
  }
}

/** The auth user behind a Zalo id, created on first sign-in. A concurrent first sign-in loses the insert and reuses the winner. */
async function accountFor(zalo: ZaloProfile): Promise<string> {
  const seen = { name: zalo.name, avatar_url: zalo.avatarUrl, last_login_at: new Date().toISOString() };
  const { data: existing, error: updateError } = await db().from("zalo_accounts").update(seen).eq("zalo_user_id", zalo.id).select("auth_user_id").maybeSingle();
  if (updateError) throw pgFailure(updateError);
  if (existing) return existing.auth_user_id;
  const { data, error } = await db().auth.admin.createUser({
    email: `${crypto.randomUUID()}@${ZALO_EMAIL_DOMAIN}`,
    email_confirm: true,
    user_metadata: { name: zalo.name },
  });
  if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
  const { error: insertError } = await db().from("zalo_accounts").insert({ zalo_user_id: zalo.id, auth_user_id: data.user.id, ...seen });
  if (!insertError) return data.user.id;
  await db().auth.admin.deleteUser(data.user.id);
  if (insertError.code === "23505") return accountFor(zalo);
  throw new Error(`zalo_accounts insert: ${insertError.message}`);
}

/** A single-use token that opens a session for this user, from a magic link nobody is sent. */
async function signInToken(authUserId: string): Promise<string> {
  const { data: user } = await db().auth.admin.getUserById(authUserId);
  const email = user.user?.email;
  if (!email) throw new Error(`auth user ${authUserId} has no email`);
  const { data, error } = await db().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`generateLink: ${error.message}`);
  return data.properties.hashed_token;
}

/**
 * "Đăng nhập bằng Zalo". /start sends the browser to Zalo, which returns to /callback. Only an active staff member gets a
 * session: the web app gets the Supabase cookies, the mobile app gets a single-use token on vinacook://auth to trade at /exchange.
 */
export const zalo = new Hono()
  .get("/start", valid("query", z.object({ client: z.enum(["web", "mobile"]).default("web") })), async (c) => {
    const flow: Flow = { state: randomToken(), verifier: randomToken(), client: c.req.valid("query").client };
    await setSignedCookie(c, COOKIE, JSON.stringify(flow), env.secretKey(), {
      path: PATH,
      httpOnly: true,
      secure: new URL(c.req.url).protocol === "https:",
      sameSite: "Lax",
      maxAge: 600,
    });
    return c.redirect(authorizeUrl({ redirectUri: callbackUrl(c), challenge: await codeChallenge(flow.verifier), state: flow.state }));
  })
  .get("/callback", async (c) => {
    const flow = await readFlow(c);
    const client = flow?.client ?? "web";
    const { code, state } = c.req.query();
    if (!flow || !code || state !== flow.state) return refuse(c, client, "failed");
    try {
      const authUserId = await accountFor(await profileFor(c, await exchangeCode(code, flow.verifier)));
      const staff = await staffByAuthUser(authUserId);
      if (!staff) return refuse(c, client, "pending");
      const token = await signInToken(authUserId);
      if (client === "mobile") return c.redirect(`${MOBILE_RETURN}?token=${encodeURIComponent(token)}`);
      const { error } = await sessionClient(c).auth.verifyOtp({ type: "email", token_hash: token });
      if (error) throw new Error(`verifyOtp: ${error.message}`);
      return c.redirect(ROLE_HOME[staff.role]);
    } catch (e) {
      console.error("zalo callback", e);
      return refuse(c, client, "failed");
    }
  })
  .post("/exchange", valid("json", z.object({ token: z.string().min(1) })), async (c) => {
    const { data, error } = await tokenClient().auth.verifyOtp({ type: "email", token_hash: c.req.valid("json").token });
    if (error || !data.session || !data.user) throw new DomainError("Đăng nhập Zalo đã hết hạn, vui lòng thử lại");
    const staff = await staffByAuthUser(data.user.id);
    if (!staff) throw new DomainError("Tài khoản chưa được cấp quyền");
    return c.json({ ...tokens(data.session), staff: profile(staff) });
  });
