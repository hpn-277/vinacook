import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Webhook } from "standardwebhooks";
import app from "../index";

const SECRET = `v1,whsec_${Buffer.from("test-hook-secret-0123456789abcdef").toString("base64")}`;
const payload = JSON.stringify({ user: { id: "00000000-0000-0000-0000-000000000001", phone: "84900000001" }, sms: { otp: "654321" } });

function signed(body: string, secret = SECRET, at = new Date()) {
  const id = "msg_1";
  return {
    "content-type": "application/json",
    "webhook-id": id,
    "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
    "webhook-signature": new Webhook(secret.replace(/^v1,/, "")).sign(id, at, body),
  };
}

const post = (headers: Record<string, string>, body = payload) => app.request("/api/v1/hooks/send-sms", { method: "POST", headers, body });

describe("POST /api/v1/hooks/send-sms", () => {
  beforeEach(() => {
    vi.stubEnv("SEND_SMS_HOOK_SECRET", SECRET);
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    for (const name of ["ZALO_APP_ID", "ZALO_SECRET_KEY", "ZALO_ZNS_TEMPLATE_ID"]) vi.stubEnv(name, "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts a correctly signed call and, without Zalo config, prints the OTP locally", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await post(signed(payload));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    expect(log).toHaveBeenCalledWith("OTP for 84900000001: 654321");
  });

  it.each([
    ["a wrong secret", () => signed(payload, `v1,whsec_${Buffer.from("another-secret-0123456789abcdefgh").toString("base64")}`)],
    ["a tampered body", () => signed(payload.replace("654321", "000000"))],
    ["a stale timestamp", () => signed(payload, SECRET, new Date(Date.now() - 60 * 60_000))],
    ["no signature", () => ({ "content-type": "application/json" })],
  ])("rejects %s with 401 and sends nothing", async (_, headers) => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await post(headers());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { http_code: 401, message: "Invalid signature" } });
    expect(log).not.toHaveBeenCalled();
  });

  it("refuses to send or print OTPs when Zalo is unset outside local dev", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await post(signed(payload));
    expect(await res.json()).toEqual({ error: { http_code: 400, message: "Chưa cấu hình gửi mã qua Zalo, vui lòng liên hệ quản lý" } });
    expect(log).not.toHaveBeenCalled();
  });
});
