import { db } from "@noodle/core/db";
import type { ZaloConfig } from "@noodle/core/env";

const REFRESH_URL = "https://oauth.zaloapp.com/v4/oa/access_token";
const SEND_URL = "https://business.openapi.zalo.me/message/template";
const REFRESH_MARGIN_MS = 5 * 60_000;

const FALLBACK = "Không gửi được mã qua Zalo, vui lòng thử lại";
const OUT_OF_QUOTA = "Hệ thống gửi mã Zalo tạm hết hạn mức, vui lòng thử lại sau hoặc liên hệ quản lý";

/** Zalo ZNS `error` codes worth a specific message; `tokenExpired` ones are retried once with a fresh access token. */
export const ZALO_ERRORS: Record<number, { message: string; tokenExpired?: true }> = {
  [-108]: { message: "Số điện thoại không hợp lệ" },
  [-118]: { message: "Số điện thoại này chưa có tài khoản Zalo" },
  [-115]: { message: OUT_OF_QUOTA },
  [-126]: { message: OUT_OF_QUOTA },
  [-211]: { message: OUT_OF_QUOTA },
  [-124]: { message: FALLBACK, tokenExpired: true },
  [-216]: { message: FALLBACK, tokenExpired: true },
  [-131]: { message: "Mẫu tin Zalo chưa được duyệt, vui lòng liên hệ quản lý" },
};

/** `message` is user-facing Vietnamese. */
export class ZaloError extends Error {
  constructor(
    readonly code: number,
    message = ZALO_ERRORS[code]?.message ?? FALLBACK,
  ) {
    super(message);
  }
}

export type ZaloTokens = { access_token: string; refresh_token: string; expires_at: number };

export type TokenStore = {
  read(): Promise<ZaloTokens | null>;
  /** Saves `next` only if the stored refresh token is still `previous`; false when another worker rotated first. */
  swap(previous: string, next: ZaloTokens): Promise<boolean>;
};

export const dbTokenStore: TokenStore = {
  async read() {
    const { data } = await db().from("zalo_tokens").select("access_token, refresh_token, expires_at").eq("id", 1).maybeSingle();
    return data && { ...data, expires_at: Date.parse(data.expires_at) };
  },
  async swap(previous, next) {
    const { data, error } = await db()
      .from("zalo_tokens")
      .update({ ...next, expires_at: new Date(next.expires_at).toISOString(), updated_at: new Date().toISOString() })
      .eq("id", 1)
      .eq("refresh_token", previous)
      .select("id");
    if (error) throw error;
    return data.length > 0;
  },
};

type RefreshReply = { access_token?: string; refresh_token?: string; expires_in?: string | number; error?: number; error_name?: string; error_description?: string };

export function zaloClient(config: ZaloConfig, store: TokenStore = dbTokenStore, fetchFn: typeof fetch = fetch, now = Date.now) {
  async function stored(): Promise<ZaloTokens> {
    const tokens = await store.read();
    if (!tokens) throw new ZaloError(0, "Chưa cấu hình gửi mã qua Zalo, vui lòng liên hệ quản lý");
    return tokens;
  }

  /** The refresh token is single-use: whoever loses the race takes the winner's tokens from the store. */
  async function refresh(stale: ZaloTokens): Promise<string> {
    const res = await fetchFn(REFRESH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", secret_key: config.secretKey },
      body: new URLSearchParams({ refresh_token: stale.refresh_token, app_id: config.appId, grant_type: "refresh_token" }),
    });
    const reply = (await res.json()) as RefreshReply;
    if (!reply.access_token || !reply.refresh_token) {
      const latest = await stored();
      if (latest.refresh_token !== stale.refresh_token) return latest.access_token;
      console.error("zalo token refresh failed", reply.error, reply.error_name, reply.error_description);
      throw new ZaloError(reply.error ?? 0, FALLBACK);
    }
    const next = { access_token: reply.access_token, refresh_token: reply.refresh_token, expires_at: now() + Number(reply.expires_in) * 1000 };
    if (await store.swap(stale.refresh_token, next)) return next.access_token;
    return (await stored()).access_token;
  }

  async function send(accessToken: string, phone: string, otp: string): Promise<number> {
    const res = await fetchFn(SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", access_token: accessToken },
      body: JSON.stringify({ phone, template_id: config.templateId, template_data: { otp }, tracking_id: crypto.randomUUID() }),
    });
    const reply = (await res.json()) as { error: number; message?: string };
    if (reply.error !== 0) console.error("zalo send failed", reply.error, reply.message);
    return reply.error;
  }

  return {
    /** `phone` is E.164 digits without the plus (toAuthPhone). */
    async sendOtp(phone: string, otp: string): Promise<void> {
      const tokens = await stored();
      let accessToken = tokens.expires_at - REFRESH_MARGIN_MS > now() ? tokens.access_token : await refresh(tokens);
      let code = await send(accessToken, phone, otp);
      if (ZALO_ERRORS[code]?.tokenExpired) {
        const latest = await stored();
        accessToken = latest.access_token !== accessToken ? latest.access_token : await refresh(latest);
        code = await send(accessToken, phone, otp);
      }
      if (code !== 0) throw new ZaloError(code);
    },
  };
}
