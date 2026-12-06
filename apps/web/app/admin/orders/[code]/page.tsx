import { OrderDetail } from "@/components/OrderDetail";
import { requireCan } from "@/lib/auth";

export default async function AdminOrderDetailPage({ params }: PageProps<"/admin/orders/[code]">) {
  const me = await requireCan("orders.view");
  return <OrderDetail code={(await params).code} viewer={{ role: me.role }} />;
}
