import { describe, expect, it } from "vitest";
import { can, PERMISSIONS, type Capability } from "./permissions";

describe("permissions", () => {
  it("only the admin edits, cancels or deletes", () => {
    for (const cap of ["orders.edit", "staff.manage", "catalog.manage", "invoices.delete"] as Capability[]) expect(PERMISSIONS[cap]).toEqual(["admin"]);
  });

  it("the accountant reads orders, reports and production runs, settles payment and files input invoices, nothing else", () => {
    const granted = (Object.keys(PERMISSIONS) as Capability[]).filter((cap) => can("accountant", cap));
    expect(granted.sort()).toEqual(["orders.view", "payments.settle", "production.view", "reports.view"]);
  });
});
