import { addDays, formatDate, parseIsoDate, productionDate, TIMEZONE, type IsoDate } from "./time";

/** How far ahead a customer may ask for delivery, counted from the default delivery date. */
export const DELIVERY_WINDOW_DAYS = 30;

/**
 * Goods leave the HCMC warehouse on the morning after their production day: the manager sends a production day's
 * orders to the factories after the cutoff, the factories produce that evening, and the warehouse receives and
 * dispatches next morning. So production_date = delivery_date - 1, and the default delivery is the morning after
 * the current production day (tomorrow before the cutoff, the day after tomorrow from the cutoff on).
 */
export const productionDateFor = (delivery: IsoDate): IsoDate => addDays(delivery, -1);

export type DeliveryWindow = { min: IsoDate; max: IsoDate };

export function deliveryWindow(now: Date, cutoff: string, timeZone = TIMEZONE): DeliveryWindow {
  const min = addDays(productionDate(now, cutoff, timeZone), 1);
  return { min, max: addDays(min, DELIVERY_WINDOW_DAYS) };
}

/**
 * `chosen` is the form's raw value; blank means the default. `chosen: false` lets the database roll a closed
 * production day forward; a date the customer picked is kept or refused, never moved.
 */
export type DeliveryChoice = { ok: true; delivery: IsoDate; chosen: boolean } | { ok: false; message: string };

export function resolveDeliveryDate(raw: string | null | undefined, window: DeliveryWindow): DeliveryChoice {
  if (!raw?.trim()) return { ok: true, delivery: window.min, chosen: false };
  const date = parseIsoDate(raw.trim());
  if (!date) return { ok: false, message: "Ngày giao không hợp lệ" };
  if (date < window.min) return { ok: false, message: `Ngày giao sớm nhất là ${formatDate(window.min)}` };
  if (date > window.max) return { ok: false, message: `Chỉ đặt trước tối đa ${DELIVERY_WINDOW_DAYS} ngày (đến ${formatDate(window.max)})` };
  return { ok: true, delivery: date, chosen: true };
}

/** "Không chọn: giao sáng ngày mai", naming the date when the default is later than tomorrow (ordered after the cutoff). */
export function defaultDeliveryHint(window: DeliveryWindow, today: IsoDate): string {
  return window.min === addDays(today, 1) ? "Không chọn: giao sáng ngày mai" : `Không chọn: giao sáng ${formatDate(window.min)}`;
}
