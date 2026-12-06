import { DomainError, pgFailure } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { selfCancellable } from "@noodle/core/domain/status";
import { transition } from "./transition";

type Owner = { phone: string } | { saleId: number };
type Canceller = { cancelled_by: "customer" } | { cancelled_by: "sale"; cancelled_by_staff_id: number };

/** "HUỶ ĐƠN": the customer proves ownership with phone + code (as the /orders lookup), a sale owns the orders credited to them. */
export async function selfCancel(code: string, owner: Owner, by: Canceller): Promise<void> {
  const base = db().from("orders").select("id, status").eq("code", code);
  const { data: order, error } = await ("phone" in owner ? base.eq("phone", owner.phone) : base.eq("sale_id", owner.saleId)).maybeSingle();
  if (error) throw pgFailure(error);
  if (!order) throw new DomainError("Không tìm thấy đơn hàng");
  if (order.status === "cancelled") throw new DomainError(`Đơn ${code} đã huỷ rồi`);
  if (!selfCancellable(order.status)) throw new DomainError(`Đơn ${code} đã gửi xưởng sản xuất, không huỷ được. Vui lòng liên hệ VinaCook.`);
  await transition("orders", order.id, "cancelled", { patch: by });
}
