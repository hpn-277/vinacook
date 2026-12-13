import { can } from "../permissions";
import type { StaffRole } from "../staff";

export const ORDER_STATUSES = ["pending_review", "placed", "in_production", "ready", "assigned", "out_for_delivery", "delivered", "failed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** In order: a run's status is its least advanced job's (see runStatus). */
export const JOB_STATUSES = ["sent", "producing", "shipping", "received", "completed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** The company has the goods: received, or received and invoiced. */
export const goodsReceived = (s: JobStatus) => s === "received" || s === "completed";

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
  received: ["completed"],
  completed: [],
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
  pending_review: "Chờ duyệt",
  placed: "Chờ gửi xưởng",
  in_production: "Đang sản xuất",
  ready: "Đã về kho",
  assigned: "Chờ lên xe",
  out_for_delivery: "Đang giao",
  delivered: "Đã giao",
  failed: "Giao thất bại",
  cancelled: "Đã hủy",
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  sent: "Chờ nhận sản xuất",
  producing: "Đang sản xuất",
  shipping: "Xưởng đã giao",
  received: "Đã nhận hàng",
  completed: "Hoàn tất",
};

/**
 * Order edges a manager clicks directly; the others happen via close-day, receive-day, assigning a driver, the driver, ship ngoài,
 * or reopen-day (in_production/ready -> placed, whole day only). cancelled -> placed ("Khôi phục") is refused by the
 * database once the order's production day is past or closed, and lands on pending_review for a customer's order never approved.
 */
/**
 * The steps a factory takes itself on a sent day: accept the order, then report the goods delivered (with a delivery photo).
 * The manager receives the goods; the run completes once an input invoice is on file (see production-run.ts).
 */
export const FACTORY_JOB_STEP = {
  sent: { to: "producing", label: "NHẬN SẢN XUẤT", done: "Đã nhận sản xuất" },
  producing: { to: "shipping", label: "ĐÃ GIAO", done: "Đã báo giao hàng cho công ty" },
} as const satisfies Partial<Record<JobStatus, { to: JobStatus; label: string; done: string }>>;
export type FactoryStepFrom = keyof typeof FACTORY_JOB_STEP;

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

/**
 * "HUỶ ĐƠN" by the customer (phone + order code) or by the order's sale: only before the company sends the order to the
 * factory. Anything later needs the admin, because the factory is already producing it.
 */
export const SELF_CANCELLABLE = ["pending_review", "placed"] as const satisfies readonly OrderStatus[];
export const selfCancellable = (status: OrderStatus) => (SELF_CANCELLABLE as readonly OrderStatus[]).includes(status);

/** The goods have left the warehouse: the order list marks these yellow so nobody dispatches them again. */
export const orderLeft = (status: OrderStatus) => status === "out_for_delivery" || status === "delivered";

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
