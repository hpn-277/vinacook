import { describe, expect, it } from "vitest";
import { can, PERMISSIONS, type Capability } from "./permissions";

describe("permissions", () => {
  it("only the admin edits, cancels or deletes", () => {
    for (const cap of ["orders.edit", "staff.manage", "catalog.manage"] as Capability[]) expect(PERMISSIONS[cap]).toEqual(["admin"]);
  });

  it("the accountant reads orders and reports and settles payment, nothing else", () => {
    const granted = (Object.keys(PERMISSIONS) as Capability[]).filter((cap) => can("accountant", cap));
    expect(granted.sort()).toEqual(["orders.view", "payments.settle", "reports.view"]);
  });
});
