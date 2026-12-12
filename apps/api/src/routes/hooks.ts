import { Hono, type Context } from "hono";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { env } from "@noodle/core/env";
import { staffByAuthUser } from "@noodle/core/staff";
import { ZaloError, zaloClient } from "../lib/zalo";

const sendSmsPayload = z.object({ user: z.object({ id: z.string(), phone: z.string() }), sms: z.object({ otp: z.string() }) });

/**
 * Supabase Auth turns a 200 carrying `error` into that HTTP error, so `message` reaches the signInWithOtp caller.
 * A non-2xx status would reach it only as a bare "Invalid payload sent to hook" 500.
 */
const deliveryError = (c: Context, message: string) => c.json({ error: { http_code: 400, message } });

/** Each ZNS message costs money; codes per staff member per rolling 24 hours. */
const OTP_DAILY_LIMIT = 5;

const isLocal = (url: string) => /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);

/** Supabase Auth hooks, signed with Standard Webhooks. */
export const hooks = new Hono().post("/send-sms", async (c) => {
  const body = await c.req.text();
  let payload: z.infer<typeof sendSmsPayload>;
  try {
    payload = sendSmsPayload.parse(new Webhook(env.sendSmsHookSecret().replace(/^v1,/, "")).verify(body, c.req.header()));
  } catch {
    return c.json({ error: { http_code: 401, message: "Invalid signature" } }, 401);
  }
  const { user, sms } = payload;

  // Local dev never spends ZNS quota: the code goes to the API log instead.
  if (isLocal(env.supabaseUrl())) {
    console.log(`OTP for ${user.phone}: ${sms.otp}`);
    return c.json({});
  }
  const zalo = env.zalo();
  if (!zalo) return deliveryError(c, "Chưa cấu hình gửi mã qua Zalo, vui lòng liên hệ quản lý");
  // Only active staff get a Zalo message, so a sign-up made straight against Supabase Auth cannot spend ZNS quota.
  if (!(await staffByAuthUser(user.id))) return c.json({});
  if (!unwrap(await db().rpc("claim_otp_send", { p_user: user.id, p_limit: OTP_DAILY_LIMIT }))) {
    return deliveryError(c, `Số này đã nhận ${OTP_DAILY_LIMIT} mã trong 24 giờ qua. Vui lòng thử lại sau hoặc liên hệ quản lý.`);
  }
  try {
    await zaloClient(zalo).sendOtp(user.phone, sms.otp);
  } catch (e) {
    if (e instanceof ZaloError) return deliveryError(c, e.message);
    throw e;
  }
  return c.json({});
});
