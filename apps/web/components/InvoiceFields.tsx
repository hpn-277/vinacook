"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { InvoiceInfo } from "@noodle/core/domain/invoice";

export type InvoiceErrors = Partial<Record<keyof InvoiceInfo, string>>;

const INPUTS = [
  { field: "company", name: "invoice_company", label: "Tên công ty / hộ kinh doanh" },
  { field: "taxId", name: "invoice_tax_id", label: "Mã số thuế", inputMode: "numeric", placeholder: "0123456789 hoặc 0123456789-001" },
  { field: "address", name: "invoice_address", label: "Địa chỉ xuất hoá đơn" },
  { field: "email", name: "invoice_email", label: "Email nhận hoá đơn", type: "email", inputMode: "email" },
] as const;

/**
 * "Xuất hoá đơn công ty": unchecked means the invoice goes to KHÁCH LẺ. Field names match lib/mutations' invoice(fd).
 * A remembered invoice starts it checked and filled in. Unchecking only hides the inputs, so rechecking keeps what was typed.
 */
export function InvoiceFields({ id, value, errors = {} }: { id: string; value?: InvoiceInfo | null; errors?: InvoiceErrors }) {
  const [wanted, setWanted] = useState(!!value);
  return (
    <>
      <Field orientation="horizontal">
        <Checkbox id={`${id}-invoice`} name="invoice" checked={wanted} onCheckedChange={(v) => setWanted(v === true)} />
        <FieldLabel htmlFor={`${id}-invoice`}>Xuất hoá đơn công ty</FieldLabel>
      </Field>
      {!wanted && <FieldDescription className="-mt-2">Không chọn: hoá đơn xuất cho khách lẻ</FieldDescription>}
      <div hidden={!wanted} className="space-y-4">
        {INPUTS.map(({ field, name, label, ...input }) => (
          <Field key={field} data-invalid={!!errors[field]}>
            <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
            <Input id={`${id}-${name}`} name={name} required={wanted} defaultValue={value?.[field]} aria-invalid={!!errors[field] || undefined} {...input} />
            <FieldError>{errors[field]}</FieldError>
          </Field>
        ))}
      </div>
    </>
  );
}
