import { describe, expect, it } from "vitest";
import { canTransition, FACTORY_JOB_STEP, JOB_STATUSES, type JobStatus, MANAGER_ORDER_MOVES, moveLabel, ORDER_STATUSES, orderMoves, type OrderStatus, selfCancellable } from "./status";

describe("order transitions", () => {
  it.each([
    ["pending_review", "placed"],
    ["pending_review", "cancelled"],
    ["placed", "in_production"],
    ["placed", "cancelled"],
    ["in_production", "ready"],
    ["ready", "assigned"],
    ["ready", "out_for_delivery"],
    ["assigned", "out_for_delivery"],
    ["out_for_delivery", "delivered"],
    ["out_for_delivery", "failed"],
    ["failed", "ready"],
    ["failed", "cancelled"],
    ["cancelled", "placed"],
  ] as const)("allows %s -> %s", (from, to) => {
    expect(canTransition("orders", from, to)).toBe(true);
  });

  it.each([
    ["pending_review", "in_production"],
    ["placed", "pending_review"],
    ["placed", "ready"],
    ["placed", "delivered"],
    ["in_production", "cancelled"],
    ["in_production", "assigned"],
    ["ready", "delivered"],
    ["ready", "cancelled"],
    ["assigned", "cancelled"],
    ["assigned", "delivered"],
    ["assigned", "failed"],
    ["out_for_delivery", "cancelled"],
    ["out_for_delivery", "ready"],
    ["failed", "out_for_delivery"],
    ["delivered", "failed"],
    ["cancelled", "ready"],
  ] as const)("rejects %s -> %s", (from, to) => {
    expect(canTransition("orders", from, to)).toBe(false);
  });

  it("failed is only reachable from out_for_delivery", () => {
    const sources = ORDER_STATUSES.filter((from) => canTransition("orders", from, "failed"));
    expect(sources).toEqual(["out_for_delivery"]);
  });

  it("delivered is terminal; cancelled can only be restored to placed or pending_review", () => {
    for (const to of ORDER_STATUSES) {
      expect(canTransition("orders", "delivered", to)).toBe(false);
      expect(canTransition("orders", "cancelled", to)).toBe(to === "placed" || to === "pending_review");
    }
  });
});

describe("job transitions", () => {
  it("factory steps forward, manager receives from any step", () => {
    expect(canTransition("production_jobs", "sent", "producing")).toBe(true);
    expect(canTransition("production_jobs", "producing", "shipping")).toBe(true);
    for (const from of ["sent", "producing", "shipping"] as const) expect(canTransition("production_jobs", from, "received")).toBe(true);
    expect(canTransition("production_jobs", "shipping", "producing")).toBe(false);
    expect(canTransition("production_jobs", "sent", "shipping")).toBe(false);
  });

  it("every factory step is a legal transition", () => {
    for (const [from, step] of Object.entries(FACTORY_JOB_STEP)) expect(canTransition("production_jobs", from as JobStatus, step!.to)).toBe(true);
  });

  it("received only moves on to completed", () => {
    for (const to of JOB_STATUSES) expect(canTransition("production_jobs", "received", to)).toBe(to === "completed");
  });
});

describe("manager order moves", () => {
  it("are all legal transitions", () => {
    for (const [from, tos] of Object.entries(MANAGER_ORDER_MOVES)) {
      for (const to of tos ?? []) expect(canTransition("orders", from as OrderStatus, to)).toBe(true);
    }
  });

  it("never let a manager skip production or delivery", () => {
    const targets = Object.values(MANAGER_ORDER_MOVES).flat();
    expect(targets).not.toContain("in_production");
    expect(targets).not.toContain("delivered");
    expect(targets).not.toContain("assigned");
    expect(targets).not.toContain("out_for_delivery");
  });

  it("only take an order back from a driver before loading", () => {
    expect(MANAGER_ORDER_MOVES.assigned).toEqual(["ready"]);
    expect(MANAGER_ORDER_MOVES.out_for_delivery).toBeUndefined();
    expect(canTransition("orders", "out_for_delivery", "ready")).toBe(false);
  });

  it("send orders back to pending only from before dispatch (reopen day)", () => {
    expect(canTransition("orders", "in_production", "placed")).toBe(true);
    expect(canTransition("orders", "ready", "placed")).toBe(true);
    for (const from of ["assigned", "out_for_delivery", "delivered", "failed"] as const) expect(canTransition("orders", from, "placed")).toBe(false);
  });

  it("label the two ways back to ready differently", () => {
    expect(moveLabel("assigned", "ready")).toBe("Hủy phân công");
    expect(moveLabel("failed", "ready")).toBe("Giao lại");
    expect(moveLabel("placed", "cancelled")).toBe("Hủy");
    expect(moveLabel("cancelled", "placed")).toBe("Khôi phục");
  });
});

describe("orderMoves", () => {
  it("admin gets every manager move; manager only takes an order back from its driver; others nothing", () => {
    for (const s of ORDER_STATUSES) {
      expect(orderMoves("admin", s)).toEqual(MANAGER_ORDER_MOVES[s] ?? []);
      expect(orderMoves("manager", s)).toEqual(s === "assigned" ? ["ready"] : []);
      expect(orderMoves("sale", s)).toEqual([]);
      expect(orderMoves("accountant", s)).toEqual([]);
    }
  });
});

describe("self-cancel window (customer or the order's sale)", () => {
  it("is open exactly until the order is sent to the factory", () => {
    expect(ORDER_STATUSES.filter(selfCancellable)).toEqual(["pending_review", "placed"]);
  });

  it("every open status can actually move to cancelled", () => {
    for (const s of ORDER_STATUSES.filter(selfCancellable)) expect(canTransition("orders", s, "cancelled")).toBe(true);
  });

  it.each(["in_production", "ready", "assigned", "out_for_delivery", "delivered", "failed", "cancelled"] as const)("is closed once %s", (s) => {
    expect(selfCancellable(s)).toBe(false);
  });
});
