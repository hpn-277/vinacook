"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import type { Cart } from "@noodle/core/domain/catalog";
import { COUNTRIES } from "@noodle/core/domain/destination";

/** A JSON value in localStorage shared by every component on the page. Storage can throw (private mode), so it degrades to the fallback. */
function localStore<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  const listeners = new Set<() => void>();
  let snapshot: string | null = null;
  const read = () => {
    try {
      return localStorage.getItem(key) ?? "null";
    } catch {
      return "null";
    }
  };
  const parse = (raw: string): T => {
    try {
      const parsed = schema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : fallback;
    } catch {
      return fallback;
    }
  };
  return {
    get: (): T => parse(read()),
    set(value: T) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {}
      snapshot = null;
      listeners.forEach((l) => l());
    },
    use(): T {
      const raw = useSyncExternalStore(
        (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
        () => (snapshot ??= read()),
        () => "null",
      );
      return parse(raw);
    },
  };
}

const cartStore = localStore<Cart>("cart-packs", z.record(z.string(), z.number()), {});

export const useCart = cartStore.use;
export function setCart(cart: Cart) {
  cartStore.set(Object.fromEntries(Object.entries(cart).filter(([, qty]) => qty > 0)));
}

const contactSchema = z.object({
  name: z.string(),
  phone: z.string(),
  destination: z
    .object({
      country: z.enum(COUNTRIES),
      region: z.string(),
      district: z.string(),
      postcode: z.string().nullable(),
      address: z.string(),
      company: z.string().nullable(),
    })
    .nullable(),
  // Contacts remembered before invoices existed have none.
  invoice: z
    .object({ company: z.string(), taxId: z.string(), address: z.string(), email: z.string() })
    .nullish()
    .transform((i) => i ?? null),
});
export type Contact = z.infer<typeof contactSchema>;

const placedSchema = z.array(z.object({ code: z.string(), phone: z.string() }));
export type PlacedRef = z.infer<typeof placedSchema>[number];

/** Orders placed from this browser, newest first: the cart's "Đơn vừa đặt", proven to the API by phone + code. */
const placedStore = localStore<PlacedRef[]>("placed-orders", placedSchema, []);
export const usePlacedOrders = placedStore.use;
export const setPlacedOrders = placedStore.set;
export function rememberPlaced(ref: PlacedRef) {
  setPlacedOrders([ref, ...placedStore.get().filter((r) => r.code !== ref.code)].slice(0, 20));
}

/** The customer of the last order placed or re-ordered from this browser. */
const contactStore = localStore<Contact | null>("customer", contactSchema.nullable(), null);
export const useContact = contactStore.use;
export const rememberContact = contactStore.set;
