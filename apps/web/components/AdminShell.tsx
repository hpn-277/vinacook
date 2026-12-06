import type { ReactNode } from "react";
import { StaffShell } from "@/components/StaffShell";
import { currentStaff } from "@/lib/auth";
import { can, type Capability } from "@noodle/core/permissions";

const LINKS: { href: string; label: string; capability: Capability }[] = [
  { href: "/admin/orders", label: "Đơn hàng", capability: "orders.view" },
  { href: "/admin", label: "Tổng quan", capability: "reports.view" },
  { href: "/admin/reports", label: "Báo cáo", capability: "reports.view" },
  { href: "/admin/drivers", label: "Sản lượng tài xế", capability: "reports.view" },
  { href: "/admin/sales", label: "KPI NVKD", capability: "reports.view" },
  { href: "/admin/shipping", label: "Ship ngoài", capability: "reports.view" },
  { href: "/admin/staff", label: "Nhân viên", capability: "staff.view" },
  { href: "/admin/factories", label: "Xưởng", capability: "production.view" },
  { href: "/admin/invoices", label: "Hoá đơn đầu vào", capability: "production.view" },
  { href: "/admin/products", label: "Sản phẩm", capability: "catalog.manage" },
];

/** Shell for /admin: each role sees the pages its capabilities open. */
export async function AdminShell({ children }: { children: ReactNode }) {
  const staff = await currentStaff();
  return <StaffShell links={staff ? LINKS.filter((l) => can(staff.role, l.capability)) : []}>{children}</StaffShell>;
}
