import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, pgFailure, unwrap } from "@noodle/core/action";
import { Constants } from "@noodle/core/database.types";
import { db } from "@noodle/core/db";
import { id, phone } from "@noodle/core/form";
import { isZaloEmail } from "@noodle/core/staff";
import { can, valid } from "../http";

const roleFields = {
  role: z.enum(Constants.public.Enums.staff_role),
  name: z.string().trim().min(1, "Nhập tên"),
  phone: phone.nullable(),
  commission_pct: z.number().min(0).max(100).nullable(),
  factory_id: id.nullable(),
};

/** Role-specific columns follow the role, matching the staff table's checks: only a sale has a commission, only a factory account a factory. */
function byRole<T extends { role: string; commission_pct: number | null; factory_id: number | null }>(s: T) {
  if (s.role === "factory" && !s.factory_id) throw new DomainError("Chọn xưởng cho tài khoản xưởng");
  return { ...s, commission_pct: s.role === "sale" ? s.commission_pct ?? 0 : null, factory_id: s.role === "factory" ? s.factory_id : null };
}

const newStaffSchema = z.object({ email: z.email("Email không hợp lệ").or(z.string().regex(/^[^\s@]+@[^\s@]+$/, "Email không hợp lệ")), ...roleFields });
const updateStaffSchema = z.object({ active: z.boolean(), ...roleFields });
const staffParam = valid("param", z.object({ id }));
const zaloAccount = z.object({ zalo_user_id: z.string().min(1, "Chọn tài khoản Zalo") });

/** A Zalo sign-in waiting on /admin/staff: its auth user has no staff row yet. */
async function pendingZalo(zaloUserId: string) {
  const { data: account, error } = await db().from("zalo_accounts").select("auth_user_id, name").eq("zalo_user_id", zaloUserId).maybeSingle();
  if (error) throw pgFailure(error);
  if (!account) throw new DomainError("Không tìm thấy tài khoản Zalo");
  const { count } = await db().from("staff").select("id", { count: "exact", head: true }).eq("auth_user_id", account.auth_user_id);
  if (count) throw new DomainError("Tài khoản Zalo này đã là nhân viên");
  return account;
}

/** A sale keeps its code or draws the next one from the database sequence (never reused); anyone else has none. */
async function refCodeFor(role: string, current: string | null): Promise<string | null> {
  if (role !== "sale") return null;
  return current ?? unwrap(await db().rpc("next_ref_code"));
}

export const staff = new Hono()
  .use(can("staff.manage"))
  /** The new staff member gets an email with a link to choose their own password (supabase/templates/invite.html). */
  .post("/", valid("json", newStaffSchema), async (c) => {
    const { email, ...fields } = c.req.valid("json");
    const row = byRole(fields);
    const { data, error } = await db().auth.admin.inviteUserByEmail(email.trim().toLowerCase());
    if (error?.code === "email_exists") throw new DomainError("Email này đã có tài khoản");
    if (error || !data.user) throw new DomainError(`Không tạo được tài khoản: ${error?.message ?? ""}`);
    const authUserId = data.user.id;
    const refCode = await refCodeFor(row.role, null);
    const { error: insertError } = await db().from("staff").insert({ ...row, ref_code: refCode, auth_user_id: authUserId });
    if (insertError) {
      await db().auth.admin.deleteUser(authUserId);
      throw new DomainError(`Không tạo được nhân viên: ${insertError.message}`);
    }
    return c.json({ message: `Đã tạo nhân viên${refCode ? ` (mã giới thiệu ${refCode})` : ""} và gửi email đặt mật khẩu tới ${email}` });
  })
  /** A new staff member who signed in with Zalo: they sign in with Zalo only, so no email is sent. */
  .post("/zalo", valid("json", zaloAccount.extend(roleFields)), async (c) => {
    const { zalo_user_id, ...fields } = c.req.valid("json");
    const row = byRole(fields);
    const account = await pendingZalo(zalo_user_id);
    const refCode = await refCodeFor(row.role, null);
    check(await db().from("staff").insert({ ...row, ref_code: refCode, auth_user_id: account.auth_user_id }));
    return c.json({ message: `Đã thêm ${row.name}${refCode ? ` (mã giới thiệu ${refCode})` : ""}, đăng nhập bằng Zalo` });
  })
  /** Dismisses a Zalo sign-in that should not become staff. Signing in again puts it back on the list. */
  .delete("/zalo/:zalo_user_id", valid("param", zaloAccount), async (c) => {
    const account = await pendingZalo(c.req.valid("param").zalo_user_id);
    const { error } = await db().auth.admin.deleteUser(account.auth_user_id);
    if (error) throw new DomainError(`Không xoá được: ${error.message}`);
    return c.json({ message: `Đã xoá ${account.name}` });
  })
  .patch("/:id", staffParam, valid("json", updateStaffSchema), async (c) => {
    const me = c.get("staff");
    const { id: staffId } = c.req.valid("param");
    const row = byRole(c.req.valid("json"));
    const target = unwrap(await db().from("staff").select("role, ref_code").eq("id", staffId).single());
    if (target.role === "admin" && staffId !== me.id) throw new DomainError("Không thể sửa tài khoản quản trị khác");
    if (staffId === me.id && !row.active) throw new DomainError("Không thể tự khóa tài khoản của mình");
    if (staffId === me.id && row.role !== target.role) throw new DomainError("Không thể tự đổi vai trò của mình");
    if (target.role === "driver" && row.role !== "driver") {
      const { count } = await db().from("orders").select("id", { count: "exact", head: true }).eq("driver_id", staffId).in("status", ["assigned", "out_for_delivery"]);
      if (count) throw new DomainError(`Tài xế còn ${count} đơn chưa giao xong; hủy phân công hoặc giao xong trước khi đổi vai trò`);
    }
    const refCode = await refCodeFor(row.role, target.ref_code);
    check(await db().from("staff").update({ ...row, ref_code: refCode }).eq("id", staffId));
    return c.json({ message: refCode && refCode !== target.ref_code ? `Đã lưu, mã giới thiệu mới ${refCode}` : "Đã lưu" });
  })
  /**
   * Lets an existing staff member also sign in with a waiting Zalo account: the Zalo id moves onto the staff member's auth
   * user, and the auth user made for it at first sign-in is deleted.
   */
  .post("/:id/zalo", staffParam, valid("json", zaloAccount), async (c) => {
    const target = unwrap(await db().from("staff").select("auth_user_id, name").eq("id", c.req.valid("param").id).single());
    const account = await pendingZalo(c.req.valid("json").zalo_user_id);
    const { count } = await db().from("zalo_accounts").select("zalo_user_id", { count: "exact", head: true }).eq("auth_user_id", target.auth_user_id);
    if (count) throw new DomainError(`${target.name} đã liên kết Zalo, hủy liên kết trước`);
    check(await db().from("zalo_accounts").update({ auth_user_id: target.auth_user_id }).eq("zalo_user_id", c.req.valid("json").zalo_user_id));
    await db().auth.admin.deleteUser(account.auth_user_id);
    return c.json({ message: `${target.name} có thể đăng nhập bằng Zalo ${account.name}` });
  })
  /** After a lost or changed Zalo account. The next sign-in with that Zalo waits on /admin/staff again. */
  .delete("/:id/zalo", staffParam, async (c) => {
    const target = unwrap(await db().from("staff").select("auth_user_id, name").eq("id", c.req.valid("param").id).single());
    check(await db().from("zalo_accounts").delete().eq("auth_user_id", target.auth_user_id));
    return c.json({ message: `Đã hủy liên kết Zalo của ${target.name}` });
  })
  /** For staff who lost or never used their invite: emails a fresh link to choose a password. */
  .post("/:id/password-link", staffParam, async (c) => {
    const { auth_user_id } = unwrap(await db().from("staff").select("auth_user_id").eq("id", c.req.valid("param").id).single());
    const { data } = await db().auth.admin.getUserById(auth_user_id);
    const email = data.user?.email;
    if (!email || isZaloEmail(email)) throw new DomainError("Tài khoản không có email");
    const { error } = await db().auth.resetPasswordForEmail(email);
    if (error) throw new DomainError(`Không gửi được email: ${error.message}`);
    return c.json({ message: `Đã gửi link đặt mật khẩu tới ${email}` });
  });
