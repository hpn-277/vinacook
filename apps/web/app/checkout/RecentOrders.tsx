"use client";

import { useEffect, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { setPlacedOrders, usePlacedOrders } from "@/components/shop/cart";
import { OrderBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import { amountDue, chargeNote, formatVnd } from "@noodle/core/domain/money";
import type { OrderStatus } from "@noodle/core/domain/status";
import { formatDate } from "@noodle/core/domain/time";

type Recent = { code: string; phone: string; status: OrderStatus; total: number; discount_pct: number; ship_charge: number; delivery_date: string; lines: string[]; cancellable: boolean };

/**
 * "Đơn vừa đặt": the orders this browser placed that can still be cancelled, so the customer can review them, add more
 * products or HUỶ ĐƠN. Once the company sends an order to the factory it leaves the cart (the lookup still shows it).
 */
export function RecentOrders() {
  const placed = usePlacedOrders();
  const [orders, setOrders] = useState<Recent[]>([]);
  const [reload, setReload] = useState(0);
  const [cancelled, setCancelled] = useState<string | null>(null);
  const key = JSON.stringify(placed);

  useEffect(() => {
    const refs = JSON.parse(key) as typeof placed;
    if (refs.length === 0) return;
    let live = true;
    api.shop["recent-orders"]
      .$post({ json: { orders: refs } })
      .then((res) => (res.ok ? (res.json() as Promise<Recent[]>) : null))
      .then((list) => {
        if (!live || !list) return;
        const open = list.filter((o) => o.cancellable);
        setOrders(open);
        if (open.length !== refs.length) setPlacedOrders(refs.filter((r) => open.some((o) => o.code === r.code)));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, reload]);

  const shown = orders.filter((o) => placed.some((p) => p.code === o.code));
  if (shown.length === 0 && !cancelled) return null;
  return (
    <section className="mb-6 space-y-3" data-testid="recent-orders">
      {cancelled && (
        <Alert role="status" className="border-green-200 bg-green-50 text-green-800">
          <AlertDescription className="text-green-800">Đã huỷ đơn {cancelled}</AlertDescription>
        </Alert>
      )}
      {shown.length > 0 && <h2 className="font-semibold">Đơn vừa đặt</h2>}
      {shown.map((o) => (
        <Card key={o.code} size="sm" data-order-code={o.code}>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2">
              <b className="mr-auto">{o.code}</b>
              <OrderBadge status={o.status} />
            </div>
            <div className="text-muted-foreground">Ngày giao: sáng {formatDate(o.delivery_date)}</div>
            <ul>
              {o.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t pt-2">
              <div>
                <b>{formatVnd(amountDue(o))}</b>
                {chargeNote(o) && <div className="text-xs text-muted-foreground">{chargeNote(o)}</div>}
              </div>
              <ActionForm
                action="customerCancelOrder"
                confirm={`Huỷ đơn ${o.code}?`}
                onSuccess={() => {
                  setCancelled(o.code);
                  setReload((n) => n + 1);
                }}
              >
                <input type="hidden" name="code" value={o.code} />
                <input type="hidden" name="phone" value={o.phone} />
                <Button variant="destructive">HUỶ ĐƠN</Button>
              </ActionForm>
            </div>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
