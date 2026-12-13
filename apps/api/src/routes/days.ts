import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { id } from "@noodle/core/form";
import { FACTORY_JOB_STEP, ORDER_STATUS_LABEL } from "@noodle/core/domain/status";
import { transition } from "../lib/transition";
import { can, valid } from "../http";
import { logUnassign } from "./orders";

const dateParam = valid("param", z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ") }));

/** A production day's lifecycle, run by the admin or the manager. */
export const days = new Hono()
  /** Each product's kg goes to the factory it belongs to (trang Sản phẩm). Refused while an order is still unreviewed. */
  .use(can("orders.dispatch"))
  .post("/:date/close", dateParam, async (c) => {
    check(await db().rpc("close_production_day", { p_date: c.req.valid("param").date }));
    return c.json({ message: "Đã gửi đơn cho các xưởng" });
  })
  /** Goods from one or more factories arrived; orders turn Đã về kho once every factory in them has delivered. */
  .post("/:date/receive", dateParam, valid("json", z.object({ factory_ids: z.array(id).min(1, "Chọn ít nhất 1 xưởng") })), async (c) => {
    const { date } = c.req.valid("param");
    const { factory_ids } = c.req.valid("json");
    const ready = unwrap(await db().rpc("receive_factories", { p_date: date, p_factory_ids: factory_ids }));
    return c.json({ message: `Đã nhận hàng ${factory_ids.length} xưởng; ${ready} đơn chuyển sang ${ORDER_STATUS_LABEL.ready}` });
  })
  /** A factory forgot "NHẬN SẢN XUẤT": the admin accepts its sent jobs of the day for it (sent -> producing). */
  .post(
    "/:date/factories/:factory_id/accept",
    can("production.act_for_factory"),
    valid("param", z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ"), factory_id: id })),
    async (c) => {
      const { date, factory_id } = c.req.valid("param");
      const step = FACTORY_JOB_STEP.sent;
      const moved = unwrap(await db().rpc("advance_factory_jobs", { p_factory_id: factory_id, p_date: date, p_from: "sent", p_to: step.to }));
      if (moved === 0) throw new DomainError("Xưởng không còn hàng chờ nhận sản xuất, tải lại trang");
      check(await db().from("admin_events").insert({ staff_id: c.get("staff").id, action: "accept_for_factory", detail: { date, factory_id, jobs: moved } }));
      return c.json({ message: `${step.done} thay xưởng` });
    },
  )
  /** "Hủy phân công tất cả": every order of the day still waiting to be loaded goes back to Đã về kho. */
  .post("/:date/unassign", dateParam, async (c) => {
    const me = c.get("staff");
    const waiting = unwrap(await db().from("orders").select("id, code, driver_id").eq("production_date", c.req.valid("param").date).eq("status", "assigned"));
    if (waiting.length === 0) throw new DomainError("Không có đơn nào đang chờ lên xe");
    for (const o of waiting) await transition("orders", o.id, "ready", { patch: { driver_id: null, departed_at: null } });
    await logUnassign(me.id, waiting.map((o) => o.code), null);
    return c.json({ message: `Đã hủy phân công ${waiting.length} đơn` });
  })
  /** "Rút lại đơn xưởng": deletes the day's factory jobs and sends its orders back to Chờ gửi xưởng (refused once any order has a driver). */
  .post("/:date/reopen", dateParam, async (c) => {
    const { date } = c.req.valid("param");
    const orders = unwrap(await db().rpc("reopen_production_day", { p_date: date, p_staff_id: c.get("staff").id }));
    return c.json({ message: `Đã rút lại đơn xưởng ngày ${date}: ${orders} đơn quay về ${ORDER_STATUS_LABEL.placed}` });
  });
