import { StaffShell } from "@/components/StaffShell";

const LINKS = [
  { href: "/driver", label: "Đơn cần giao" },
  { href: "/driver/month", label: "Tổng quan tháng" },
];

export default function DriverLayout({ children }: LayoutProps<"/driver">) {
  return <StaffShell links={LINKS}>{children}</StaffShell>;
}
