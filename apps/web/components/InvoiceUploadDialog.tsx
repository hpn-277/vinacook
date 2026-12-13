"use client";

import { FileUp } from "lucide-react";
import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { PURCHASE_INVOICE_KIND_LABEL, PURCHASE_INVOICE_KINDS } from "@noodle/core/domain/purchase-invoice";
import type { InvoiceableRun } from "@noodle/core/queries/purchase-invoices";
import { formatDate } from "@noodle/core/domain/time";

type Run = { factoryId: number; date: string };

/**
 * Upload a hoá đơn đầu vào or bảng kê 02 (photo or PDF); closes once saved. With `run` it belongs to that production run;
 * with `runs` the uploader may pick one, or leave it unlinked (another supplier).
 */
export function InvoiceUploadDialog({ today, ...target }: { today: string } & ({ run: Run } | { runs: InvoiceableRun[] })) {
  const [open, setOpen] = useState(false);
  const fixed = "run" in target ? target.run : null;
  const [picked, setPicked] = useState("");
  const run = fixed ?? ("runs" in target ? target.runs.find((r) => runKey(r) === picked) : undefined);
  const form = fixed ? `invoice-${fixed.factoryId}-${fixed.date}` : "invoice-new";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={fixed ? "outline" : "default"} className="w-full sm:w-auto" data-testid={fixed ? `invoice-upload-${fixed.date}` : "invoice-upload"}>
          <FileUp data-icon="inline-start" />
          Tải hoá đơn đầu vào
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Hoá đơn đầu vào{fixed && ` · lô ${formatDate(fixed.date)}`}</DialogTitle>
          <DialogDescription>Ảnh chụp hoặc tệp PDF của hoá đơn, hoặc bảng kê 02. Lô sản xuất hoàn tất khi đã có hoá đơn và công ty đã nhận hàng.</DialogDescription>
        </DialogHeader>
        <ActionForm
          action="uploadInvoice"
          onSuccess={() => {
            setOpen(false);
            setPicked("");
          }}
        >
          {run && (
            <>
              <input type="hidden" name="factory_id" value={run.factoryId} />
              <input type="hidden" name="production_date" value={run.date} />
            </>
          )}
          <FieldGroup>
            {"runs" in target && (
              <Field>
                <FieldLabel htmlFor={`${form}-run`}>Lô sản xuất</FieldLabel>
                <NativeSelect id={`${form}-run`} value={picked} onChange={(e) => setPicked(e.target.value)} className="w-full">
                  <NativeSelectOption value="">Không thuộc xưởng (nhà cung cấp khác)</NativeSelectOption>
                  {target.runs.map((r) => (
                    <NativeSelectOption key={runKey(r)} value={runKey(r)}>
                      {r.factoryName} · lô {formatDate(r.date)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <FieldDescription>Chọn lô khi hoá đơn là của xưởng đã giao hàng; lô hoàn tất khi công ty đã nhận hàng.</FieldDescription>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor={`${form}-kind`}>Loại chứng từ</FieldLabel>
              <NativeSelect id={`${form}-kind`} name="kind" defaultValue="invoice" className="w-full">
                {PURCHASE_INVOICE_KINDS.map((k) => (
                  <NativeSelectOption key={k} value={k}>
                    {PURCHASE_INVOICE_KIND_LABEL[k]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${form}-file`}>Tệp (ảnh hoặc PDF)</FieldLabel>
              <Input id={`${form}-file`} name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required />
              <FieldDescription>Tối đa 10MB.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${form}-supplier`}>Nhà cung cấp</FieldLabel>
              <Input id={`${form}-supplier`} name="supplier_name" maxLength={200} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${form}-amount`}>Số tiền (đ, không bắt buộc)</FieldLabel>
                <Input id={`${form}-amount`} name="amount" type="number" inputMode="numeric" min={1} step={1} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${form}-date`}>Ngày hoá đơn</FieldLabel>
                <Input key={run ? runKey(run) : ""} id={`${form}-date`} name="invoice_date" type="date" defaultValue={run?.date ?? today} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor={`${form}-note`}>Ghi chú</FieldLabel>
              <Textarea id={`${form}-note`} name="note" rows={2} maxLength={1000} />
            </Field>
            <Button type="submit">Lưu hoá đơn</Button>
          </FieldGroup>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

const runKey = (r: Run) => `${r.factoryId}|${r.date}`;
