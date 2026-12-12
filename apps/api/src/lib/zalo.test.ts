import { describe, expect, it } from "vitest";
import { ZaloError, zaloClient, type TokenStore, type ZaloTokens } from "./zalo";

const NOW = 1_800_000_000_000;
const config = { appId: "app", secretKey: "secret", templateId: "tpl" };

function memoryStore(initial: ZaloTokens) {
  let row = initial;
  const store: TokenStore & { row: () => ZaloTokens; beforeSwap?: () => void } = {
    row: () => row,
    read: async () => row,
    async swap(previous, next) {
      store.beforeSwap?.();
      if (row.refresh_token !== previous) return false;
      row = next;
      return true;
    },
  };
  return store;
}

type Call = { url: string; headers: Record<string, string>; body: string };

/** Replies to refresh and send calls from queues; records every call. */
function fakeZalo(replies: { refresh?: object[]; send?: object[] }) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
    const queue = url.includes("oauth") ? replies.refresh : replies.send;
    return new Response(JSON.stringify(queue?.shift()));
  }) as typeof fetch;
  return { fetchFn, calls, sends: () => calls.filter((c) => !c.url.includes("oauth")), refreshes: () => calls.filter((c) => c.url.includes("oauth")) };
}

const fresh = { access_token: "A1", refresh_token: "R1", expires_at: NOW + 3600_000 };
const ok = { error: 0, message: "Success", data: { msg_id: "m" } };

describe("zaloClient.sendOtp", () => {
  it("sends the template with the stored token while it is fresh", async () => {
    const zalo = fakeZalo({ send: [ok] });
    await zaloClient(config, memoryStore(fresh), zalo.fetchFn, () => NOW).sendOtp("84900000001", "123456");
    expect(zalo.refreshes()).toHaveLength(0);
    expect(zalo.sends()[0].headers.access_token).toBe("A1");
    expect(JSON.parse(zalo.sends()[0].body)).toMatchObject({ phone: "84900000001", template_id: "tpl", template_data: { otp: "123456" } });
  });

  it("refreshes within 5 minutes of expiry and persists the rotated pair", async () => {
    const store = memoryStore({ ...fresh, expires_at: NOW + 4 * 60_000 });
    const zalo = fakeZalo({ refresh: [{ access_token: "A2", refresh_token: "R2", expires_in: "90000" }], send: [ok] });
    await zaloClient(config, store, zalo.fetchFn, () => NOW).sendOtp("84900000001", "123456");
    expect(new URLSearchParams(zalo.refreshes()[0].body).get("refresh_token")).toBe("R1");
    expect(zalo.refreshes()[0].headers.secret_key).toBe("secret");
    expect(zalo.sends()[0].headers.access_token).toBe("A2");
    expect(store.row()).toEqual({ access_token: "A2", refresh_token: "R2", expires_at: NOW + 90_000_000 });
  });

  it("uses the winner's token when another worker rotated first (swap updates 0 rows)", async () => {
    const store = memoryStore({ ...fresh, expires_at: NOW - 1 });
    store.beforeSwap = () => {
      store.beforeSwap = undefined;
      void store.swap("R1", { access_token: "A-other", refresh_token: "R-other", expires_at: NOW + 3600_000 });
    };
    const zalo = fakeZalo({ refresh: [{ access_token: "A-mine", refresh_token: "R-mine", expires_in: 90000 }], send: [ok] });
    await zaloClient(config, store, zalo.fetchFn, () => NOW).sendOtp("84900000001", "123456");
    expect(store.row().refresh_token).toBe("R-other");
    expect(zalo.sends()[0].headers.access_token).toBe("A-other");
  });

  it("uses the winner's token when the refresh token was already spent by another worker", async () => {
    const store = memoryStore({ ...fresh, expires_at: NOW - 1 });
    const zalo = fakeZalo({ send: [ok] });
    const fetchFn = (async (url: string, init: RequestInit) => {
      if (url.includes("oauth")) {
        await store.swap("R1", { access_token: "A-other", refresh_token: "R-other", expires_at: NOW + 3600_000 });
        return new Response(JSON.stringify({ error: -14014, message: "Invalid refresh token" }));
      }
      return zalo.fetchFn(url, init);
    }) as typeof fetch;
    await zaloClient(config, store, fetchFn, () => NOW).sendOtp("84900000001", "123456");
    expect(zalo.sends()[0].headers.access_token).toBe("A-other");
  });

  it.each([-124, -216])("refreshes once and retries when Zalo rejects the token (%i)", async (code) => {
    const store = memoryStore(fresh);
    const zalo = fakeZalo({ refresh: [{ access_token: "A2", refresh_token: "R2", expires_in: 90000 }], send: [{ error: code, message: "expired" }, ok] });
    await zaloClient(config, store, zalo.fetchFn, () => NOW).sendOtp("84900000001", "123456");
    expect(zalo.sends().map((s) => s.headers.access_token)).toEqual(["A1", "A2"]);
    expect(store.row().refresh_token).toBe("R2");
  });

  it("gives up after one retry", async () => {
    const zalo = fakeZalo({ refresh: [{ access_token: "A2", refresh_token: "R2", expires_in: 90000 }], send: [{ error: -124 }, { error: -124 }] });
    await expect(zaloClient(config, memoryStore(fresh), zalo.fetchFn, () => NOW).sendOtp("84900000001", "1")).rejects.toThrow(ZaloError);
    expect(zalo.sends()).toHaveLength(2);
  });

  it.each([
    [-108, "Số điện thoại không hợp lệ"],
    [-118, "Số điện thoại này chưa có tài khoản Zalo"],
    [-115, "Hệ thống gửi mã Zalo tạm hết hạn mức, vui lòng thử lại sau hoặc liên hệ quản lý"],
    [-126, "Hệ thống gửi mã Zalo tạm hết hạn mức, vui lòng thử lại sau hoặc liên hệ quản lý"],
    [-211, "Hệ thống gửi mã Zalo tạm hết hạn mức, vui lòng thử lại sau hoặc liên hệ quản lý"],
    [-131, "Mẫu tin Zalo chưa được duyệt, vui lòng liên hệ quản lý"],
    [-999, "Không gửi được mã qua Zalo, vui lòng thử lại"],
  ])("maps Zalo error %i to a Vietnamese message without retrying", async (code, message) => {
    const zalo = fakeZalo({ send: [{ error: code, message: "x" }] });
    await expect(zaloClient(config, memoryStore(fresh), zalo.fetchFn, () => NOW).sendOtp("84900000001", "1")).rejects.toMatchObject({ code, message });
    expect(zalo.calls).toHaveLength(1);
  });
});
