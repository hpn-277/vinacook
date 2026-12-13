import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { pgFailure } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { itemLabel } from "@noodle/core/domain/catalog";
import { formatVnd } from "@noodle/core/domain/money";
import { selfCancellable } from "@noodle/core/domain/status";
import { formatDate } from "@noodle/core/domain/time";
import { destination, invoice, phone, shipCharge } from "@noodle/core/form";
import { amountLine, orderItems, placeOrder, saleIdForRefCode } from "@noodle/core/orders";
import { REF_COOKIE } from "@noodle/core/ref";
import { REORDER_FIELDS, toReorderSource } from "@noodle/core/reorder";
import { selfCancel } from "../lib/self-cancel";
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
      shipCharge: 0,
    });
    return c.json({ message: `Đơn ${order.code} · ${amountLine(order)} · Giao sáng ${formatDate(order.delivery_date)}`, code: order.code });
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
  /**
   * Public. The cart's "Đơn vừa đặt": orders this browser placed, each proven by phone + code like the /orders lookup.
   * Unknown or mismatched pairs are left out, so the browser can forget them.
   */
  .post("/recent-orders", valid("json", z.object({ orders: z.array(z.object({ code: z.string().max(20), phone })).max(20) })), async (c) => {
    const wanted = c.req.valid("json").orders;
    if (wanted.length === 0) return c.json([]);
    const { data, error } = await db()
      .from("orders")
      .select("code, phone, status, total, discount_pct, ship_charge, delivery_date, order_items(pack_name, pack_qty, qty_kg, products(name))")
      .in("code", wanted.map((o) => o.code))
      .order("created_at", { ascending: false });
    if (error) throw pgFailure(error);
    c.header("Cache-Control", "no-store");
    return c.json(
      data
        .filter((o) => wanted.some((w) => w.code === o.code && w.phone === o.phone))
        .map((o) => ({
          code: o.code,
          phone: o.phone,
          status: o.status,
          total: o.total,
          discount_pct: o.discount_pct,
          ship_charge: o.ship_charge,
          delivery_date: o.delivery_date,
          lines: o.order_items.map(itemLabel),
          cancellable: selfCancellable(o.status),
        })),
    );
  })
  /** Public. "HUỶ ĐƠN" from the cart, only before the order is sent to the factory. */
  .post("/orders/:code/cancel", valid("param", z.object({ code: z.string().max(20) })), valid("json", z.object({ phone })), async (c) => {
    const { code } = c.req.valid("param");
    await selfCancel(code, { phone: c.req.valid("json").phone }, { cancelled_by: "customer" });
    return c.json({ message: `Đã huỷ đơn ${code}` });
  })
  .post("/staff-orders", can("orders.enter"), valid("json", z.object({ name: z.string().trim().min(1, "Nhập tên khách"), ship_charge: shipCharge, ...contact })), async (c) => {
    const me = c.get("staff");
    const { delivery_date, ship_charge, ...body } = c.req.valid("json");
    const order = await placeOrder({
      ...body,
      deliveryDate: delivery_date,
      createdBy: me.role === "sale" ? "sale" : "manager", // order_creator keeps "manager" for staff-office orders
      createdByStaffId: me.id,
      claimSaleId: me.role === "sale" ? me.id : null,
      shipCharge: ship_charge,
    });
    const base = `Đã tạo đơn ${order.code} · ${amountLine(order)}, giao sáng ${formatDate(order.delivery_date)}.`;
    return c.json({ message: order.claimed_by_other ? `${base} Lưu ý: khách này thuộc nhân viên khác, đơn tính cho nhân viên đó.` : base });
  });
