import { can } from "../permissions";
import type { StaffRole } from "../staff";

export const ORDER_STATUSES = ["pending_review", "placed", "in_production", "ready", "assigned", "out_for_delivery", "delivered", "failed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const JOB_STATUSES = ["sent", "producing", "shipping", "received"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_review: ["placed", "cancelled"],
  placed: ["in_production", "cancelled"],
  in_production: ["ready", "placed"],
  ready: ["assigned", "placed", "out_for_delivery"],
  assigned: ["out_for_delivery", "ready"],
  out_for_delivery: ["delivered", "failed"],
  delivered: [],
  failed: ["ready", "cancelled"],
  cancelled: ["placed", "pending_review"],
};

export const JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  sent: ["producing", "received"],
  producing: ["shipping", "received"],
  shipping: ["received"],
  received: [],
};

export const MACHINES = {
  orders: ORDER_TRANSITIONS,
  production_jobs: JOB_TRANSITIONS,
} as const;
export type Machine = keyof typeof MACHINES;
export type StatusOf<M extends Machine> = keyof (typeof MACHINES)[M] & string;

export function canTransition<M extends Machine>(machine: M, from: StatusOf<M>, to: StatusOf<M>): boolean {
  const table = MACHINES[machine] as Record<string, readonly string[]>;
  return table[from].includes(to);
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_review: "Chưa duyệt",
  placed: "Chờ xử lý",
  in_production: "Đang sản xuất",
  ready: "Đã nhận hàng",
  assigned: "Chờ lên xe",
  out_for_delivery: "Đang giao",
  delivered: "Đã giao",
  failed: "Giao thất bại",
  cancelled: "Đã hủy",
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  sent: "Chờ xác nhận",
  producing: "Đang sản xuất",
  shipping: "Đang giao hàng",
  received: "Đã nhận hàng",
};

/**
 * Order edges a manager clicks directly; the others happen via close-day, receive-day, assigning a driver, the driver, ship ngoài,
 * or reopen-day (in_production/ready -> placed, whole day only). cancelled -> placed ("Khôi phục") is refused by the
 * database once the order's production day is past or closed, and lands on pending_review for a customer's order never approved.
 */
/** The one step a factory takes itself on a sent day: confirm the order, then ship the finished goods. The manager receives. */
export const FACTORY_JOB_STEP: Partial<Record<JobStatus, { to: JobStatus; label: string; done: string }>> = {
  sent: { to: "producing", label: "Xác nhận đã nhận đơn", done: "Đã xác nhận đơn, bắt đầu sản xuất" },
  producing: { to: "shipping", label: "Đã xong, đang giao hàng", done: "Đã báo đang giao hàng cho công ty" },
};

export const MANAGER_ORDER_MOVES: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending_review: ["cancelled"],
  placed: ["cancelled"],
  assigned: ["ready"],
  failed: ["ready", "cancelled"],
  cancelled: ["placed"],
};

/** What a role may click on one order: "orders.edit" every MANAGER_ORDER_MOVES edge, "orders.dispatch" only "Hủy phân công". */
export function orderMoves(role: StaffRole, from: OrderStatus): readonly OrderStatus[] {
  if (can(role, "orders.edit")) return MANAGER_ORDER_MOVES[from] ?? [];
  return can(role, "orders.dispatch") && from === "assigned" ? ["ready"] : [];
}

/** Phone and address can be corrected until the order is delivered or cancelled. */
export const CONTACT_EDITABLE = (status: OrderStatus) => status !== "delivered" && status !== "cancelled";

/** Button text depends on where the order is: assigned -> ready takes it back from the driver, failed -> ready re-dispatches. */
export function moveLabel(from: OrderStatus, to: OrderStatus): string {
  if (to === "cancelled") return "Hủy";
  if (from === "cancelled") return "Khôi phục";
  return from === "assigned" ? "Hủy phân công" : "Giao lại";
}

export type ProductStatus = "pending" | "approved" | "rejected";

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Không duyệt",
};
