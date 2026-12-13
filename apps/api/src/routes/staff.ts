import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { Constants } from "@noodle/core/database.types";
import { db } from "@noodle/core/db";
import { toAuthPhone } from "@noodle/core/domain/phone";
import { id, phone } from "@noodle/core/form";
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

const newStaffSchema = z
  .object({ email: z.literal("").or(z.email("Email không hợp lệ")).or(z.string().regex(/^[^\s@]+@[^\s@]+$/, "Email không hợp lệ")), ...roleFields })
  .refine((s) => s.email || s.phone, "Nhập email hoặc số điện thoại");
const updateStaffSchema = z.object(roleFields);
const staffParam = valid("param", z.object({ id }));

/** A sale keeps its code or draws the next one from the database sequence (never reused); anyone else has none. */
async function refCodeFor(role: string, current: string | null): Promise<string | null> {
  if (role !== "sale") return null;
  return current ?? unwrap(await db().rpc("next_ref_code"));
}

export const staff = new Hono()
  .use(can("staff.manage"))
  /**
   * With an email, the new staff member gets a link to choose their own password (supabase/templates/invite.html).
   * Phone only: they choose it themselves after a Zalo code ("Lần đầu / Quên mật khẩu?" on /login).
   */
  .post("/", valid("json", newStaffSchema), async (c) => {
    const { email, ...fields } = c.req.valid("json");
    const row = byRole(fields);
    const { data, error } = email
      ? await db().auth.admin.inviteUserByEmail(email.trim().toLowerCase())
      : await db().auth.admin.createUser({ phone: toAuthPhone(row.phone!), phone_confirm: true });
    if (error?.code === "email_exists") throw new DomainError("Email này đã có tài khoản");
    if (error?.code === "phone_exists") throw new DomainError("Số điện thoại này đã có tài khoản");
    if (error || !data.user) throw new DomainError(`Không tạo được tài khoản: ${error?.message ?? ""}`);
    const authUserId = data.user.id;
    const refCode = await refCodeFor(row.role, null);
    const { error: insertError } = await db().from("staff").insert({ ...row, ref_code: refCode, auth_user_id: authUserId });
    if (insertError) {
      await db().auth.admin.deleteUser(authUserId);
      throw new DomainError(`Không tạo được nhân viên: ${insertError.message}`);
    }
    const code = refCode ? ` (mã giới thiệu ${refCode})` : "";
    return c.json({
      message: email
        ? `Đã tạo nhân viên${code} và gửi email đặt mật khẩu tới ${email}`
        : `Đã tạo nhân viên${code}. Nhân viên vào trang đăng nhập, bấm "Lần đầu / Quên mật khẩu?" để nhận mã qua Zalo số ${row.phone}`,
    });
  })
  .patch("/:id", staffParam, valid("json", updateStaffSchema), async (c) => {
    const me = c.get("staff");
    const { id: staffId } = c.req.valid("param");
    const row = byRole(c.req.valid("json"));
    const target = unwrap(await db().from("staff").select("role, ref_code").eq("id", staffId).single());
    if (target.role === "admin" && staffId !== me.id) throw new DomainError("Không thể sửa tài khoản quản trị khác");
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
   * Removes an employee from the list and blocks their login. The row stays (deactivated) so past orders, commission
   * and reports keep their names; the phone is freed for a new account.
   */
  .post("/:id/remove", staffParam, async (c) => {
    const me = c.get("staff");
    const { id: staffId } = c.req.valid("param");
    const target = unwrap(await db().from("staff").select("name, role").eq("id", staffId).eq("active", true).single());
    if (staffId === me.id) throw new DomainError("Không thể tự xoá tài khoản của mình");
    if (target.role === "admin") throw new DomainError("Không thể xoá tài khoản quản trị");
    if (target.role === "driver") {
      const { count } = await db().from("orders").select("id", { count: "exact", head: true }).eq("driver_id", staffId).in("status", ["assigned", "out_for_delivery"]);
      if (count) throw new DomainError(`Tài xế còn ${count} đơn chưa giao xong; hủy phân công hoặc giao xong trước khi xoá`);
    }
    check(await db().from("staff").update({ active: false, phone: null }).eq("id", staffId));
    check(await db().from("admin_events").insert({ staff_id: me.id, action: "remove_staff", detail: { staff_id: staffId, name: target.name } }));
    return c.json({ message: `Đã xoá nhân viên ${target.name}` });
  })
  /** For staff who lost or never used their invite: emails a fresh link to choose a password. */
  .post("/:id/password-link", staffParam, async (c) => {
    const { auth_user_id } = unwrap(await db().from("staff").select("auth_user_id").eq("id", c.req.valid("param").id).single());
    const { data } = await db().auth.admin.getUserById(auth_user_id);
    const email = data.user?.email;
    if (!email) throw new DomainError("Tài khoản không có email");
    const { error } = await db().auth.resetPasswordForEmail(email);
    if (error) throw new DomainError(`Không gửi được email: ${error.message}`);
    return c.json({ message: `Đã gửi link đặt mật khẩu tới ${email}` });
  });
