import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { CONTACT_EDITABLE, ORDER_STATUS_LABEL, ORDER_STATUSES, orderMoves } from "@noodle/core/domain/status";
import { destination, id, phone, shipCharge } from "@noodle/core/form";
import { DISCOUNT_OPTIONS } from "@noodle/core/domain/money";
import { transition } from "../lib/transition";
import { can, valid } from "../http";

const orderParam = valid("param", z.object({ id }));

export async function logUnassign(staffId: number, codes: string[], driverId: number | null) {
  check(await db().from("admin_events").insert({ staff_id: staffId, action: "unassign", detail: { codes, driver_id: driverId } }));
}

/** Dispatch and single-order moves (admin and manager, see orderMoves); editing an order is admin-only. */
export const orders = new Hono()
  /** Sets the order's customer's chiết khấu for their next orders, and re-prices this order while it is unpaid. */
  .post(
    "/:id/customer-discount",
    can("customers.discount"),
    orderParam,
    valid("json", z.object({ discount_pct: z.coerce.number().refine((n) => (DISCOUNT_OPTIONS as readonly number[]).includes(n), "Chiết khấu không hợp lệ") })),
    async (c) => {
      const { id: orderId } = c.req.valid("param");
      const { discount_pct } = c.req.valid("json");
      const order = unwrap(await db().from("orders").select("customer_id, status, payment_status").eq("id", orderId).single());
      check(await db().from("customers").update({ discount_pct }).eq("id", order.customer_id));
      const reprice = order.status !== "cancelled" && order.payment_status === "unpaid";
      if (reprice) {
        check(await db().from("orders").update({ discount_pct }).eq("id", orderId));
        check(await db().rpc("recompute_order_total", { p_order_id: orderId }));
      }
      return c.json({ message: reprice ? `Đã đặt chiết khấu ${discount_pct}% cho khách và đơn này` : `Đã đặt chiết khấu ${discount_pct}% cho các đơn sau của khách` });
    },
  )
  /** Phí ship thu khách, while the order is unpaid and not cancelled. */
  .post("/:id/ship-charge", can("orders.ship_charge"), orderParam, valid("json", z.object({ ship_charge: shipCharge })), async (c) => {
    const { id: orderId } = c.req.valid("param");
    const order = unwrap(await db().from("orders").select("status, payment_status").eq("id", orderId).single());
    if (order.status === "cancelled" || order.payment_status === "paid") throw new DomainError("Đơn đã thu tiền hoặc đã hủy, không sửa phí ship được");
    check(await db().from("orders").update({ ship_charge: c.req.valid("json").ship_charge }).eq("id", orderId));
    return c.json({ message: "Đã lưu phí ship" });
  })
  .post("/assign", can("orders.dispatch"), valid("json", z.object({ driver_id: id, order_ids: z.array(id).min(1, "Chọn ít nhất 1 đơn") })), async (c) => {
    const { driver_id, order_ids } = c.req.valid("json");
    const { data: driver } = await db().from("staff").select("id").eq("id", driver_id).eq("role", "driver").eq("active", true).maybeSingle();
    if (!driver) throw new DomainError("Tài xế không hợp lệ");
    for (const orderId of order_ids) await transition("orders", orderId, "assigned", { patch: { driver_id: driver.id, returned_by: null, return_reason: null } });
    return c.json({ message: `Đã giao ${order_ids.length} đơn cho tài xế` });
  })
  .post("/:id/move", can("orders.dispatch"), orderParam, valid("json", z.object({ to: z.enum(ORDER_STATUSES) })), async (c) => {
    const me = c.get("staff");
    const { id: orderId } = c.req.valid("param");
    const { to } = c.req.valid("json");
    const order = unwrap(await db().from("orders").select("code, status, driver_id").eq("id", orderId).single());
    if (!orderMoves(me.role, order.status).includes(to)) throw new DomainError("Thao tác không hợp lệ cho đơn này");
    // Back to Đã nhận hàng drops the driver or the outside carrier, so the order can be dispatched afresh.
    const redispatch = { driver_id: null, departed_at: null, ship_carrier: null };
    // order_creator's "manager" stands for office staff, as on staff-entered orders.
    const cancelled = { cancelled_by: "manager", cancelled_by_staff_id: me.id } as const;
    await transition("orders", orderId, to, to === "ready" ? { patch: redispatch } : to === "cancelled" ? { patch: cancelled } : {});
    if (order.status === "assigned") await logUnassign(me.id, [order.code], order.driver_id);
    return c.json({});
  })
  .use(can("orders.edit"))
  /** "Sửa SĐT, địa chỉ": corrects where the order goes, logging old and new values. The customer record is left alone. */
  .patch(
    "/:id/contact",
    orderParam,
    valid("json", z.object({ phone, destination })),
    async (c) => {
      const me = c.get("staff");
      const { id: orderId } = c.req.valid("param");
      const { phone: newPhone, destination: d } = c.req.valid("json");
      const order = unwrap(
        await db().from("orders").select("code, status, phone, country, region, district, postcode, address, company").eq("id", orderId).single(),
      );
      if (!CONTACT_EDITABLE(order.status)) throw new DomainError(`Đơn ${ORDER_STATUS_LABEL[order.status]} không sửa được`);
      const { code: _code, status: _status, ...before } = order;
      const after = { phone: newPhone, country: d.country, region: d.region, district: d.district, postcode: d.postcode, address: d.address, company: d.company };
      if (JSON.stringify(before) === JSON.stringify(after)) return c.json({ message: "Không có gì thay đổi" });
      check(await db().from("orders").update(after).eq("id", orderId).eq("status", order.status));
      check(await db().from("admin_events").insert({ staff_id: me.id, action: "edit_contact", detail: { code: order.code, before, after } }));
      return c.json({ message: "Đã lưu" });
    },
  )
  /** B/L number and port/airport of loading, once the admin has booked the shipment. Blank clears. */
  .patch(
    "/:id/shipping",
    orderParam,
    valid("json", z.object({ bl_no: z.string().trim().max(100), loading_port: z.string().trim().max(200) })),
    async (c) => {
      const { bl_no, loading_port } = c.req.valid("json");
      check(await db().from("orders").update({ bl_no: bl_no || null, loading_port: loading_port || null }).eq("id", c.req.valid("param").id));
      return c.json({ message: "Đã lưu thông tin vận chuyển" });
    },
  );
