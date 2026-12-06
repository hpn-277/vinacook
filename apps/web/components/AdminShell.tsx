import type { ReactNode } from "react";
import { StaffShell } from "@/components/StaffShell";
import { currentStaff } from "@/lib/auth";

const MANAGER_LINKS = [
  { href: "/admin/orders", label: "Đơn hàng" },
  { href: "/admin", label: "Tổng quan" },
  { href: "/admin/staff", label: "Nhân viên" },
  { href: "/admin/factories", label: "Xưởng" },
];

const ADMIN_LINKS = [
  ...MANAGER_LINKS,
  { href: "/admin/products", label: "Sản phẩm" },
];

const ACCOUNTANT_LINKS = [{ href: "/admin/factories", label: "Xưởng" }];

/** Shell for /admin. The manager sees only the read-only pages, the accountant the factories' runs and invoices. */
export async function AdminShell({ children }: { children: ReactNode }) {
  const staff = await currentStaff();
  const links = staff?.role === "admin" ? ADMIN_LINKS : staff?.role === "accountant" ? ACCOUNTANT_LINKS : MANAGER_LINKS;
  return <StaffShell links={links}>{children}</StaffShell>;
}
