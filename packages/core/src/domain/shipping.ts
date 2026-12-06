import { z } from "zod";
import type { Database } from "../database.types";
import { localDate, type IsoDate } from "./time";

type Enum<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];

/** Ship ngoài: an outside carrier delivers the order instead of a driver. One booking is booked, then delivered or failed. */
export const SHIP_CARRIERS = ["xanh_sm", "ahamove", "grab", "lalamove", "other"] as const satisfies readonly Enum<"ship_carrier">[];
export type ShipCarrier = (typeof SHIP_CARRIERS)[number];

export const SHIP_CARRIER_LABEL: Record<ShipCarrier, string> = {
  xanh_sm: "Xanh SM",
  ahamove: "Ahamove",
  grab: "Grab",
  lalamove: "Lalamove",
  other: "Khác",
};

export const SHIP_STATUSES = ["booked", "delivered", "failed"] as const satisfies readonly Enum<"ship_status">[];
export type ShipStatus = (typeof SHIP_STATUSES)[number];

export const SHIP_STATUS_LABEL: Record<ShipStatus, string> = { booked: "Đang giao", delivered: "Giao thành công", failed: "Giao thất bại" };

export const SHIP_FAIL_REASONS = ["customer_refused", "address_not_found", "other"] as const satisfies readonly Enum<"ship_fail_reason">[];
export type ShipFailReason = (typeof SHIP_FAIL_REASONS)[number];

export const SHIP_FAIL_REASON_LABEL: Record<ShipFailReason, string> = {
  customer_refused: "Khách hàng không nhận đơn",
  address_not_found: "Không tìm được địa chỉ",
  other: "Khác",
};

/** "Khác" carries the carrier's name; the listed carriers need none. */
export type Carrier = { kind: Exclude<ShipCarrier, "other"> } | { kind: "other"; name: string };

/** "Khác" needs a note saying what happened; the listed reasons may add one. */
export type ShipFailure = { reason: Exclude<ShipFailReason, "other">; note: string | null } | { reason: "other"; note: string };

/** Display name, also stored on orders.ship_carrier while the order is out: "Ahamove", or the typed name for "Khác". */
export function carrierName(carrier: ShipCarrier, other: string | null): string {
  return carrier === "other" ? (other ?? SHIP_CARRIER_LABEL.other) : SHIP_CARRIER_LABEL[carrier];
}

/** The text kept in orders.fail_reason, which every order view already shows. */
export function failureText(f: ShipFailure): string {
  if (f.reason === "other") return f.note;
  return f.note ? `${SHIP_FAIL_REASON_LABEL[f.reason]}: ${f.note}` : SHIP_FAIL_REASON_LABEL[f.reason];
}

const optText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((s) => s || null);

/** Multipart fields of a booking (the photo is checked by the API). Shipper name and phone are optional: often a one-off rider. */
export const bookingFields = z
  .object({
    carrier: z.enum(SHIP_CARRIERS, { message: "Chọn hãng ship" }),
    carrier_other: optText(100, "Tên hãng ship tối đa 100 ký tự"),
    fee: z
      .string({ message: "Nhập phí ship" })
      .trim()
      .min(1, "Nhập phí ship")
      .pipe(z.coerce.number<string>({ message: "Phí ship không hợp lệ" }).int("Phí ship không hợp lệ").min(0, "Phí ship không hợp lệ").max(100_000_000, "Phí ship không hợp lệ")),
    shipper_name: optText(100, "Tên shipper tối đa 100 ký tự"),
    shipper_phone: optText(20, "SĐT shipper không hợp lệ").refine((s) => s === null || /^\+?[\d\s.]{8,20}$/.test(s), "SĐT shipper không hợp lệ"),
    note: optText(500, "Ghi chú tối đa 500 ký tự"),
  })
  .transform((f, ctx) => {
    let carrier: Carrier;
    if (f.carrier !== "other") carrier = { kind: f.carrier };
    else if (f.carrier_other) carrier = { kind: "other", name: f.carrier_other };
    else {
      ctx.addIssue({ code: "custom", path: ["carrier_other"], message: "Nhập tên hãng ship" });
      return z.NEVER;
    }
    return { carrier, fee: f.fee, shipperName: f.shipper_name, shipperPhone: f.shipper_phone, note: f.note };
  });

export const failureFields = z
  .object({
    reason: z.enum(SHIP_FAIL_REASONS, { message: "Chọn lý do giao thất bại" }),
    note: optText(500, "Ghi chú tối đa 500 ký tự"),
  })
  .transform((f, ctx): ShipFailure => {
    if (f.reason !== "other") return { reason: f.reason, note: f.note };
    if (f.note) return { reason: "other", note: f.note };
    ctx.addIssue({ code: "custom", path: ["note"], message: "Nhập lý do giao thất bại" });
    return z.NEVER;
  });

export type ShipmentRow = { booked_at: string; carrier: ShipCarrier; fee: number; status: ShipStatus; fail_reason: ShipFailReason | null };

export type ShipTotals = { count: number; fee: number } & Record<ShipStatus, number>;

const emptyTotals = (): ShipTotals => ({ count: 0, fee: 0, booked: 0, delivered: 0, failed: 0 });

function add(t: ShipTotals, r: ShipmentRow) {
  t.count += 1;
  t.fee += r.fee;
  t[r.status] += 1;
}

/**
 * Daily and monthly cost of outside carriers. A booking counts on the local day it was booked, whatever happened next:
 * a failed delivery still cost its fee.
 */
export function shippingReport(rows: readonly ShipmentRow[]) {
  const total = emptyTotals();
  const days = new Map<IsoDate, ShipTotals>();
  const carriers = Object.fromEntries(SHIP_CARRIERS.map((c) => [c, emptyTotals()])) as Record<ShipCarrier, ShipTotals>;
  const failReasons = Object.fromEntries(SHIP_FAIL_REASONS.map((r) => [r, 0])) as Record<ShipFailReason, number>;
  for (const r of rows) {
    const day = localDate(new Date(r.booked_at));
    if (!days.has(day)) days.set(day, emptyTotals());
    add(total, r);
    add(days.get(day)!, r);
    add(carriers[r.carrier], r);
    if (r.fail_reason) failReasons[r.fail_reason] += 1;
  }
  return { total, days, carriers, failReasons };
}
