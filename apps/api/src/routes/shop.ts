import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { pgFailure } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { formatVnd } from "@noodle/core/domain/money";
import { formatDate } from "@noodle/core/domain/time";
import { destination, invoice, phone } from "@noodle/core/form";
import { orderItems, placeOrder, saleIdForRefCode } from "@noodle/core/orders";
import { REF_COOKIE } from "@noodle/core/ref";
import { REORDER_FIELDS, toReorderSource } from "@noodle/core/reorder";
import { can, valid } from "../http";

const contact = {
  phone,
  destination,
  invoice,
  note: z.string().trim().default(""),
  /** YYYY-MM-DD; blank means next morning. Checked against the window in placeOrder. */
  delivery_date: z.string().trim().default(""),
  items: orderItems,
};

/** Placing orders: customers from the public shop, sales and the admin on a customer's behalf. */
export const shop = new Hono()
  /** Public. A sale's ref link (cookie set by the web app's /r/<code>) claims the customer. */
  .post("/orders", valid("json", z.object({ name: z.string().trim().min(1, "Nhập tên"), ...contact })), async (c) => {
    const { delivery_date, ...body } = c.req.valid("json");
    const order = await placeOrder({
      ...body,
      deliveryDate: delivery_date,
      createdBy: "customer",
      createdByStaffId: null,
      claimSaleId: await saleIdForRefCode(getCookie(c, REF_COOKIE)),
    });
    return c.json({ message: `Đơn ${order.code} · Tổng ${formatVnd(order.total)} · Giao sáng ${formatDate(order.delivery_date)}`, code: order.code });
  })
  /** Public. The newest order for a phone the browser remembered; same exposure as the /orders lookup. */
  .get("/last-order", valid("query", z.object({ phone: z.string().default("") })), async (c) => {
    const parsed = phone.safeParse(c.req.valid("query").phone);
    if (!parsed.success) return c.json(null);
    const { data, error } = await db()
      .from("orders")
      .select(REORDER_FIELDS)
      .eq("phone", parsed.data)
      .order("created_at", { ascending: false })
      .order("id", { referencedTable: "order_items" })
      .limit(1)
      .maybeSingle();
    if (error) throw pgFailure(error);
    c.header("Cache-Control", "no-store");
    return c.json(data ? toReorderSource(data) : null);
  })
  .post("/staff-orders", can("orders.enter"), valid("json", z.object({ name: z.string().trim().min(1, "Nhập tên khách"), ...contact })), async (c) => {
    const me = c.get("staff");
    const { delivery_date, ...body } = c.req.valid("json");
    const order = await placeOrder({
      ...body,
      deliveryDate: delivery_date,
      createdBy: me.role === "sale" ? "sale" : "manager", // order_creator keeps "manager" for staff-office orders
      createdByStaffId: me.id,
      claimSaleId: me.role === "sale" ? me.id : null,
    });
    const base = `Đã tạo đơn ${order.code} · Tổng ${formatVnd(order.total)}, giao sáng ${formatDate(order.delivery_date)}.`;
    return c.json({ message: order.claimed_by_other ? `${base} Lưu ý: khách này thuộc nhân viên khác, đơn tính cho nhân viên đó.` : base });
  });
