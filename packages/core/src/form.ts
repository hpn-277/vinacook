import { z } from "zod";
import { DomainError } from "./action";
import { COUNTRIES, destinationError, type Destination } from "./domain/destination";
import { invoiceIssues, type InvoiceInfo } from "./domain/invoice";

export function parseForm<S extends z.ZodType>(schema: S, fd: FormData): z.infer<S> {
  const result = schema.safeParse(Object.fromEntries(fd));
  if (!result.success) throw new DomainError(result.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  return result.data;
}

export const id = z.coerce.number().int().positive();
/** VN or AU numbers, stored in local form: "+61 414 578 383" -> "0414578383", "+84 912…" -> "0912…". */
export const phone = z
  .string()
  .transform((s) => s.replace(/[\s.()-]/g, "").replace(/^\+(61|84)/, "0"))
  .pipe(z.string().regex(/^0\d{9,10}$/, "Số điện thoại không hợp lệ"));

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => s || null);

/** Where the order goes; see destinationError for the per-country rules. */
export const destination = z
  .object({
    country: z.enum(COUNTRIES, { message: "Chọn quốc gia" }),
    region: z.string().trim().max(100),
    district: z.string().trim().max(100),
    postcode: optText(10),
    address: z.string().trim().max(500),
    company: optText(200),
  })
  .transform((d): Destination => ({ ...d, postcode: d.country === "AU" ? d.postcode : null }))
  .superRefine((d, ctx) => {
    const issue = destinationError(d);
    if (issue) ctx.addIssue({ code: "custom", message: issue.message, path: [issue.field] });
  });

/** The buyer's VAT invoice details; null or absent means KHÁCH LẺ. See invoiceIssues for the rules. */
export const invoice = z
  .object({
    company: z.string().trim().max(200),
    taxId: z.string().trim().max(30),
    address: z.string().trim().max(500),
    email: z.string().trim().max(200),
  })
  .superRefine((i: InvoiceInfo, ctx) => {
    for (const issue of invoiceIssues(i)) ctx.addIssue({ code: "custom", message: issue.message, path: [issue.field] });
  })
  .nullish()
  .transform((i) => i ?? null);
export const kg =z.coerce.number().min(0, "Số kg không hợp lệ").max(100000);

/** Phí ship thu khách in đồng; blank is 0. */
export const shipCharge = z.coerce.number({ message: "Phí ship không hợp lệ" }).int("Phí ship không hợp lệ").min(0, "Phí ship không hợp lệ").max(100_000_000, "Phí ship không hợp lệ").default(0);
