"use client";

import { Search, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ActionForm } from "@/components/ActionForm";
import { QtyStepper } from "@/components/QtyStepper";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cartLines, packSize, priceRangeLabel, type Cart, type CatalogProduct } from "@noodle/core/domain/catalog";
import { afterDiscount, formatKg, formatVnd } from "@noodle/core/domain/money";
import { packPrice, priceLines } from "@noodle/core/domain/pricing";

/** "Mì Trứng" and "mi trung" match: lowercase, accents and đ stripped. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

type Props = {
  catalog: CatalogProduct[];
  /** The looked-up customer's chiết khấu %, applied by the server too. */
  discountPct: number;
  /** Customer fields, rendered server-side with the looked-up defaults. */
  children: ReactNode;
};

export function StaffOrderForm({ catalog, discountPct, children }: Props) {
  const [cart, setCart] = useState<Cart>({});
  const [ship, setShip] = useState("");
  const [query, setQuery] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const setQty = (packId: number, qty: number) => setCart((c) => ({ ...c, [packId]: Math.max(0, Math.floor(qty) || 0) }));

  const order = priceLines(cartLines(catalog, cart));
  const shipVnd = Math.max(0, Math.floor(Number(ship)) || 0);
  const pickedIds = new Set(order.lines.map((l) => l.product.id));
  const q = fold(query.trim());
  const shown = catalog.filter((p) => (!onlyPicked || pickedIds.has(p.id)) && (!q || fold(p.name).includes(q)));

  return (
    <ActionForm
      action="placeStaffOrder"
      onSuccess={() => {
        setCart({});
        setShip("");
      }}
    >
      <div className="flex flex-col gap-4">
        {children}
        <FieldSet className="gap-3">
          <FieldLegend variant="label">Sản phẩm</FieldLegend>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder="Tìm sản phẩm…"
              aria-label="Tìm sản phẩm"
              className="pr-8 pl-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Xoá tìm kiếm"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={onlyPicked ? "picked" : "all"}
            onValueChange={(v) => v && setOnlyPicked(v === "picked")}
            aria-label="Lọc sản phẩm"
          >
            <ToggleGroupItem value="all">Tất cả ({catalog.length})</ToggleGroupItem>
            <ToggleGroupItem value="picked">Đã chọn ({pickedIds.size})</ToggleGroupItem>
          </ToggleGroup>
          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{onlyPicked && !q ? "Chưa chọn sản phẩm nào" : "Không tìm thấy sản phẩm"}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {shown.map((p) => (
                <li key={p.id}>
                  <ProductRow product={p} cart={cart} setQty={setQty} picked={pickedIds.has(p.id)} />
                </li>
              ))}
            </ul>
          )}
          {/* Every picked qty is submitted, including products the search hides. */}
          {Object.entries(cart).map(([packId, qty]) => qty > 0 && <input key={packId} type="hidden" name={`qty_${packId}`} value={qty} />)}
        </FieldSet>
        <Field>
          <FieldLabel htmlFor="order-note">Ghi chú</FieldLabel>
          <Textarea id="order-note" name="note" rows={2} />
        </Field>
        <Field>
          <FieldLabel htmlFor="order-ship-charge">Phí ship thu khách (đ)</FieldLabel>
          <Input id="order-ship-charge" name="ship_charge" type="number" inputMode="numeric" min={0} step={1000} value={ship} onChange={(e) => setShip(e.target.value)} placeholder="0" className="w-48" />
        </Field>
        <Card size="sm" className="sticky bottom-3 gap-2 px-3 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-muted-foreground">
                {order.lines.length ? `Tạm tính · ${formatKg(order.totalKg)}` : "Tạm tính"}
                {discountPct > 0 && ` · chiết khấu ${discountPct}%`}
                {shipVnd > 0 && ` · ship ${formatVnd(shipVnd)}`}
              </div>
              <div className="text-lg font-bold" data-testid="order-due">
                {formatVnd(afterDiscount(order.total, discountPct) + shipVnd)}
              </div>
            </div>
            <Button type="submit" size="lg" className="h-11 px-6 text-base" disabled={order.lines.length === 0}>
              Tạo đơn
            </Button>
          </div>
        </Card>
      </div>
    </ActionForm>
  );
}

function ProductRow({
  product: p,
  cart,
  setQty,
  picked,
}: {
  product: CatalogProduct;
  cart: Cart;
  setQty: (packId: number, qty: number) => void;
  picked: boolean;
}) {
  return (
    <Card size="sm" className={`h-full gap-2 px-3 ${picked ? "ring-2 ring-primary" : ""}`} data-product={p.name}>
      <div className="flex items-center gap-3">
        {p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
        ) : (
          <div className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xl font-bold text-primary">{p.name.charAt(0)}</div>
        )}
        <div className="min-w-0">
          <div className="font-semibold">{p.name}</div>
          <div className="text-xs text-muted-foreground">{priceRangeLabel(p.packs.map((pack) => pack.price_per_kg))}</div>
        </div>
      </div>
      <ul className="divide-y rounded-lg border">
        {p.packs.map((pack) => (
          <li key={pack.id} className="flex items-center justify-between gap-2 px-2 py-1">
            <span className="flex items-center gap-2 text-sm">
              {pack.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pack.image_url} alt="" className="size-7 shrink-0 object-contain" />
              )}
              {packSize(pack)}
              <span className="text-xs text-muted-foreground">{formatVnd(packPrice(pack.kg_per_unit, pack.price_per_kg))}</span>
            </span>
            <QtyStepper label={`${p.name} - ${packSize(pack)}`} value={cart[pack.id] ?? 0} onChange={(q) => setQty(pack.id, q)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
