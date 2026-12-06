import Link from "next/link";
import { FactoryDialog } from "@/components/admin/FactoryDialog";
import { PageTitle } from "@/components/page-title";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { INVOICE_STAFF_ROLES } from "@noodle/core/domain/purchase-invoice";

/** Every factory, with or without a login, and the products it makes. */
export default async function FactoriesPage() {
  const me = await requireRole(...INVOICE_STAFF_ROLES);
  const [factories, products, accounts, waiting] = await Promise.all([
    db().from("factories").select("id, name, address, phone, active").order("active", { ascending: false }).order("name").then(unwrap),
    db().from("products").select("id, name, factory_id").order("name").then(unwrap),
    db().from("staff").select("factory_id").eq("role", "factory").eq("active", true).then(unwrap),
    db().from("production_jobs").select("factory_id").eq("status", "received").then(unwrap),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 [&_h1]:mb-0">
        <PageTitle>Xưởng sản xuất</PageTitle>
        {me.role === "admin" && <FactoryDialog />}
      </div>
      <p className="text-sm text-muted-foreground">
        Xưởng được thêm ở đây, không nằm trong danh sách nhân viên. Mỗi sản phẩm thuộc đúng một xưởng: mở xưởng để xem và chuyển sản phẩm về xưởng. Để xưởng đăng
        nhập, tạo tài khoản vai trò Xưởng ở trang{" "}
        <Link href="/admin/staff" className="text-primary underline-offset-4 hover:underline">
          Nhân viên
        </Link>
        .
      </p>
      <Card size="sm">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Xưởng</TableHead>
                <TableHead>Sản phẩm</TableHead>
                <TableHead className="text-right">Tài khoản</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {factories.map((f) => {
                const made = products.filter((p) => p.factory_id === f.id);
                const logins = accounts.filter((a) => a.factory_id === f.id).length;
                const needInvoice = waiting.some((j) => j.factory_id === f.id);
                return (
                  <TableRow key={f.id} className={f.active ? undefined : "opacity-60"} data-factory-row={f.name}>
                    <TableCell className="align-top">
                      <Link href={`/admin/factories/${f.id}`} className="font-medium text-primary hover:underline">
                        {f.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        {[f.address, f.phone].filter(Boolean).join(" · ")}
                        {!f.active && <Badge variant="outline">Ngừng hoạt động</Badge>}
                        {needInvoice && <Badge className="bg-amber-100 text-amber-900">Chờ hoá đơn</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="align-top text-sm whitespace-normal">
                      {made.length ? made.map((p) => p.name).join(", ") : <span className="text-muted-foreground">Chưa có sản phẩm</span>}
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">{logins || <span className="text-muted-foreground">Chưa có</span>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
