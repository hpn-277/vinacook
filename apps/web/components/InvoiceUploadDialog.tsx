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

/** Upload a hoá đơn đầu vào or bảng kê 02 (photo or PDF) for one production run; closes once saved. */
export function InvoiceUploadDialog({ factoryId, date, today }: { factoryId: number; date: string; today: string }) {
  const [open, setOpen] = useState(false);
  const form = `invoice-${factoryId}-${date}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full sm:w-auto" data-testid={`invoice-upload-${date}`}>
          <FileUp data-icon="inline-start" />
          Tải hoá đơn đầu vào
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hoá đơn đầu vào · lô {date}</DialogTitle>
          <DialogDescription>Ảnh chụp hoặc tệp PDF của hoá đơn, hoặc bảng kê 02. Lô sản xuất hoàn tất khi đã có hoá đơn và công ty đã nhận hàng.</DialogDescription>
        </DialogHeader>
        <ActionForm action="uploadInvoice" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="factory_id" value={factoryId} />
          <input type="hidden" name="production_date" value={date} />
          <FieldGroup>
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${form}-amount`}>Số tiền (đ, không bắt buộc)</FieldLabel>
                <Input id={`${form}-amount`} name="amount" type="number" inputMode="numeric" min={1} step={1} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${form}-date`}>Ngày hoá đơn</FieldLabel>
                <Input id={`${form}-date`} name="invoice_date" type="date" defaultValue={today} />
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
