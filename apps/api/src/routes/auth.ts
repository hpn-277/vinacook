import type { AuthError } from "@supabase/supabase-js";
import { Hono } from "hono";
import { z } from "zod";
import { DomainError } from "@noodle/core/action";
import { ROLE_HOME, staffByAuthUser, type Staff, type StaffRole } from "@noodle/core/staff";
import { Constants } from "@noodle/core/database.types";
import { db } from "@noodle/core/db";
import { toAuthPhone } from "@noodle/core/domain/phone";
import { phone } from "@noodle/core/form";
import { role, valid } from "../http";
import { sessionClient, tokenClient } from "../session";

const ALL_ROLES = Constants.public.Enums.staff_role as unknown as StaffRole[];

/** `email` holds an email or a phone number (the field kept its name so older app builds still sign in). */
const loginSchema = z.object({ email: z.string().trim(), password: z.string() });
const BAD_LOGIN = "Sai email/số điện thoại hoặc mật khẩu";

function credentials({ email: login, password }: z.infer<typeof loginSchema>) {
  if (login.includes("@")) return { email: login, password };
  const parsed = phone.safeParse(login);
  if (!parsed.success) throw new DomainError(BAD_LOGIN);
  return { phone: toAuthPhone(parsed.data), password };
}

const otpSendSchema = z.object({ phone });
const otpVerifySchema = z.object({ phone, token: z.string().trim().regex(/^\d{6}$/, "Mã gồm 6 chữ số") });
const OTP_SENT = "Nếu số này là của nhân viên, mã đã được gửi qua Zalo";
const OTP_INVALID = "Mã không đúng hoặc đã hết hạn";

function otpSendError(error: AuthError): void {
  // No auth user has this phone: answer as if sent, so the form cannot probe staff phones.
  if (error.code === "otp_disabled") return;
  if (error.code === "over_sms_send_rate_limit") throw new DomainError("Vui lòng đợi một phút rồi gửi lại mã");
  // The send_sms hook (routes/hooks.ts) reports delivery failures as http_code 400 with a Vietnamese message and no code.
  if (error.status === 400 && error.code === "unknown") throw new DomainError(error.message);
  console.error("signInWithOtp", error.code, error.status, error.message);
  throw new DomainError("Không gửi được mã, vui lòng thử lại");
}
const resetSchema = z.object({ email: z.email("Email không hợp lệ") });
const passwordSchema = z
  .object({ password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, "Hai mật khẩu không khớp");

const profile = ({ id, name, role, phone, ref_code, factory_id }: Staff) => ({ id, name, role, phone, ref_code, factory_id });

type TokenSession = { access_token: string; refresh_token: string; expires_at?: number };
const tokens = (s: TokenSession) => ({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? 0 });

/**
 * Web sign-in (`/login`) sets the Supabase session cookies. Token clients (mobile) use `/session` and `/refresh`
 * and send `Authorization: Bearer <access_token>`.
 */
export const auth = new Hono()
  .post("/login", valid("json", loginSchema), async (c) => {
    const supabase = sessionClient(c);
    const { data, error } = await supabase.auth.signInWithPassword(credentials(c.req.valid("json")));
    if (error || !data.user) throw new DomainError(BAD_LOGIN);
    const { data: staff } = await db().from("staff").select("role").eq("auth_user_id", data.user.id).eq("active", true).maybeSingle();
    if (!staff) {
      await supabase.auth.signOut();
      throw new DomainError("Tài khoản chưa được cấp quyền");
    }
    return c.json({ redirect: ROLE_HOME[staff.role] });
  })
  /**
   * First sign-in or forgotten password: a 6-digit code over Zalo to an active staff phone (send_sms hook), then
   * `/otp/verify` signs in and sends them to /set-password. Mobile uses `/otp/session` and `/password` instead.
   */
  .post("/otp/send", valid("json", otpSendSchema), async (c) => {
    const { error } = await tokenClient().auth.signInWithOtp({ phone: toAuthPhone(c.req.valid("json").phone), options: { shouldCreateUser: false } });
    if (error) otpSendError(error);
    return c.json({ message: OTP_SENT });
  })
  .post("/otp/verify", valid("json", otpVerifySchema), async (c) => {
    const { phone, token } = c.req.valid("json");
    const supabase = sessionClient(c);
    const { data, error } = await supabase.auth.verifyOtp({ phone: toAuthPhone(phone), token, type: "sms" });
    if (error || !data.user) throw new DomainError(OTP_INVALID);
    if (!(await staffByAuthUser(data.user.id))) {
      await supabase.auth.signOut();
      throw new DomainError("Tài khoản chưa được cấp quyền");
    }
    return c.json({ redirect: "/set-password" });
  })
  .post("/otp/session", valid("json", otpVerifySchema), async (c) => {
    const { phone, token } = c.req.valid("json");
    const { data, error } = await tokenClient().auth.verifyOtp({ phone: toAuthPhone(phone), token, type: "sms" });
    if (error || !data.session || !data.user) throw new DomainError(OTP_INVALID);
    const staff = await staffByAuthUser(data.user.id);
    if (!staff) throw new DomainError("Tài khoản chưa được cấp quyền");
    return c.json({ ...tokens(data.session), staff: profile(staff) });
  })
  /** Token clients (mobile) choose a new password after `/otp/session`; the web uses `/set-password`. */
  .post("/password", role(...ALL_ROLES), valid("json", passwordSchema), async (c) => {
    const { error } = await db().auth.admin.updateUserById(c.get("staff").auth_user_id, { password: c.req.valid("json").password });
    if (error) throw new DomainError("Không đặt được mật khẩu, vui lòng thử lại");
    return c.json({ message: "Đã đặt mật khẩu mới" });
  })
  .post("/logout", async (c) => {
    await sessionClient(c).auth.signOut();
    return c.json({ redirect: "/login" });
  })
  /** Same answer whether or not the email has an account, so the form cannot be used to probe staff emails. */
  .post("/forgot-password", valid("json", resetSchema), async (c) => {
    const { error } = await sessionClient(c).auth.resetPasswordForEmail(c.req.valid("json").email.trim().toLowerCase());
    if (error) console.error("resetPasswordForEmail", error.code, error.message);
    return c.json({ message: "Nếu email này có tài khoản, link đặt lại mật khẩu đã được gửi. Kiểm tra hộp thư (cả mục Spam)." });
  })
  .post("/set-password", valid("json", passwordSchema), async (c) => {
    const supabase = sessionClient(c);
    const { error } = await supabase.auth.updateUser({ password: c.req.valid("json").password });
    if (error) throw new DomainError(error.code === "same_password" ? "Mật khẩu mới phải khác mật khẩu cũ" : "Không đặt được mật khẩu, vui lòng lấy mã hoặc link mới");
    const { data } = await supabase.auth.getClaims();
    const staff = data?.claims?.sub ? await staffByAuthUser(data.claims.sub) : null;
    if (!staff) {
      await supabase.auth.signOut();
      return c.json({ redirect: "/login?password=set" });
    }
    return c.json({ redirect: ROLE_HOME[staff.role] });
  })
  .post("/session", valid("json", loginSchema), async (c) => {
    const { data, error } = await tokenClient().auth.signInWithPassword(credentials(c.req.valid("json")));
    if (error || !data.session) throw new DomainError(BAD_LOGIN);
    const staff = await staffByAuthUser(data.user.id);
    if (!staff) throw new DomainError("Tài khoản chưa được cấp quyền");
    return c.json({ ...tokens(data.session), staff: profile(staff) });
  })
  .post("/refresh", valid("json", z.object({ refresh_token: z.string().min(1) })), async (c) => {
    const { data, error } = await tokenClient().auth.refreshSession(c.req.valid("json"));
    if (error || !data.session || !data.user) return c.json({ error: "Phiên đăng nhập đã hết hạn" }, 401);
    const staff = await staffByAuthUser(data.user.id);
    if (!staff) return c.json({ error: "Tài khoản chưa được cấp quyền" }, 401);
    return c.json({ ...tokens(data.session), staff: profile(staff) });
  })
  .get("/me", role(...ALL_ROLES), (c) => c.json(profile(c.get("staff"))));
