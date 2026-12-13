const vnd = new Intl.NumberFormat("vi-VN");

export function formatVnd(amount: number): string {
  return `${vnd.format(amount)}đ`;
}

export function formatKg(kg: number): string {
  return `${vnd.format(kg)} kg`;
}

export const DISCOUNT_OPTIONS = [0, 5, 10, 15, 20] as const;
export type DiscountPct = (typeof DISCOUNT_OPTIONS)[number];

/** orders.total is the goods after chiết khấu; the customer also pays phí ship thu khách, which is never discounted. */
export const amountDue = (o: { total: number; ship_charge: number }) => o.total + o.ship_charge;

/** Goods value after a chiết khấu, rounded to the đồng as recompute_order_total does. */
export const afterDiscount = (goods: number, pct: number) => Math.round((goods * (100 - pct)) / 100);

/** "Đã chiết khấu 10% · gồm ship 30.000đ" under an amount due; empty when neither applies. */
export function chargeNote(o: { discount_pct: number; ship_charge: number }): string {
  const parts = [o.discount_pct ? `đã chiết khấu ${o.discount_pct}%` : "", o.ship_charge ? `gồm ship ${formatVnd(o.ship_charge)}` : ""].filter(Boolean).join(" · ");
  return parts && parts[0].toUpperCase() + parts.slice(1);
}
