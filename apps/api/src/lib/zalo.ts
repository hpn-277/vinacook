import { env } from "@noodle/core/env";

/** Zalo Social API v4 login (developers.zalo.me/docs/social-api): PKCE authorization code, then `/me`. */

export type ZaloProfile = { id: string; name: string; avatarUrl: string | null };

/** `code` is Zalo's own error number, e.g. -501 when /me is called from outside Vietnam. */
export class ZaloError extends Error {
  constructor(
    message: string,
    readonly code: number | undefined,
  ) {
    super(message);
  }
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function codeChallenge(verifier: string) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

export function authorizeUrl({ redirectUri, challenge, state }: { redirectUri: string; challenge: string; state: string }) {
  const url = new URL("https://oauth.zaloapp.com/v4/permission");
  url.search = new URLSearchParams({ app_id: env.zaloAppId(), redirect_uri: redirectUri, code_challenge: challenge, state }).toString();
  return url.toString();
}

/** Zalo answers HTTP 200 with `error` set on failure, so every response is checked by body. */
export async function exchangeCode(code: string, verifier: string): Promise<string> {
  const res = await fetch("https://oauth.zaloapp.com/v4/access_token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", secret_key: env.zaloSecretKey() },
    body: new URLSearchParams({ code, app_id: env.zaloAppId(), grant_type: "authorization_code", code_verifier: verifier }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: number; error_name?: string; error_description?: string };
  if (!body.access_token) throw new Error(`Zalo access_token: ${res.status} ${body.error ?? ""} ${body.error_name ?? ""} ${body.error_description ?? ""}`);
  return body.access_token;
}

export async function fetchProfile(accessToken: string): Promise<ZaloProfile> {
  const res = await fetch("https://graph.zalo.me/v2.0/me?fields=id,name,picture", { headers: { access_token: accessToken } });
  const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string; picture?: { data?: { url?: string } }; error?: number; message?: string };
  if (!body.id || (body.error ?? 0) !== 0) throw new ZaloError(`Zalo /me: ${res.status} ${body.error ?? ""} ${body.message ?? ""}`, body.error);
  return { id: body.id, name: body.name?.trim() || "Người dùng Zalo", avatarUrl: body.picture?.data?.url ?? null };
}
