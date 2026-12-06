import type { StaffRole } from "./staff";

/**
 * Who may do what in the shared office area (/admin and its API). Web pages (`requireCan`), API routes (`can`) and
 * which controls a page renders all read this one table. The single-role areas (/sale, /driver, /factory) keep `role(...)`.
 * Deleting or cancelling anything is "orders.edit", the admin's alone.
 */
export const PERMISSIONS = {
  /** Every order, any day, and its detail page. */
  "orders.view": ["admin", "manager", "accountant"],
  /** Close, receive and reopen a day; assign or unassign drivers. */
  "orders.dispatch": ["admin", "manager"],
  /** Ship ngoài: book an outside carrier and record the outcome; a sale only for their own orders (the SQL functions check it). */
  "orders.ship": ["admin", "manager", "sale"],
  /** Duyệt / Không hợp lệ; a sale only for their own customers (checked in the route). */
  "orders.review": ["admin", "manager", "sale"],
  /** Cancel, restore, correct contact or shipping details. */
  "orders.edit": ["admin"],
  /** Staff-entered orders. */
  "orders.enter": ["admin", "sale"],
  /** Gạch nợ and its undo; a sale only marks their own customers' orders paid (set_payment enforces it). */
  "payments.settle": ["admin", "manager", "accountant", "sale"],
  /** Month overview, driver output, sale KPIs. */
  "reports.view": ["admin", "manager", "accountant"],
  "staff.view": ["admin", "manager"],
  "staff.manage": ["admin"],
  /** Products and factories. */
  "catalog.manage": ["admin"],
  /** Factories list, production runs with their delivery photos and input invoices; uploading an invoice for any factory. */
  "production.view": ["admin", "manager", "accountant"],
  /** Deleting an input invoice. */
  "invoices.delete": ["admin"],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Capability = keyof typeof PERMISSIONS;
export type RoleWith<C extends Capability> = (typeof PERMISSIONS)[C][number];

export const can = (role: StaffRole, capability: Capability): boolean => (PERMISSIONS[capability] as readonly StaffRole[]).includes(role);
