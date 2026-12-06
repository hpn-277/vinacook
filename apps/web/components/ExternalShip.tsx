"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { ImageFileInput } from "@/components/ImageFileInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatus } from "@noodle/core/domain/status";
import { SHIP_CARRIER_LABEL, SHIP_CARRIERS, SHIP_FAIL_REASON_LABEL, SHIP_FAIL_REASONS, type ShipCarrier, type ShipFailReason } from "@noodle/core/domain/shipping";

/** Screenshots must stay readable, so photos keep more pixels than product images. */
const PHOTO_SIDE = 1600;

type Order = { id: number; code: string; status: OrderStatus; ship_carrier: string | null };

/** "Ship ngoài" buttons (admin, manager, the order's sale): book a carrier for a received order, then mark it delivered or failed. */
export function ExternalShip({ order }: { order: Order }) {
  if (order.status === "ready") return <BookShip order={order} />;
  if (order.status === "out_for_delivery" && order.ship_carrier) {
    return (
      <div className="flex flex-wrap gap-2">
        <ShipDelivered order={order} />
        <ShipFailed order={order} />
      </div>
    );
  }
  return null;
}

function BookShip({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  const [carrier, setCarrier] = useState<ShipCarrier | "">("");
  const form = `book-ship-${order.id}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Đặt ship ngoài</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đặt ship ngoài đơn {order.code}</DialogTitle>
          <DialogDescription>Đơn chuyển sang Đang giao. Ảnh đặt ship (hoặc chuyển khoản cho shipper) được lưu làm bằng chứng.</DialogDescription>
        </DialogHeader>
        <ActionForm id={form} action="bookShip" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="order_id" value={order.id} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${form}-carrier`}>Hãng ship</FieldLabel>
              <NativeSelect
                id={`${form}-carrier`}
                name="carrier"
                required
                value={carrier}
                onChange={(e) => setCarrier(e.currentTarget.value as ShipCarrier)}
                className="w-full"
              >
                <NativeSelectOption value="" disabled>
                  Chọn hãng ship
                </NativeSelectOption>
                {SHIP_CARRIERS.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {SHIP_CARRIER_LABEL[c]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            {carrier === "other" && (
              <Field>
                <FieldLabel htmlFor={`${form}-carrier-other`}>Tên hãng ship</FieldLabel>
                <Input id={`${form}-carrier-other`} name="carrier_other" required maxLength={100} placeholder="Be, Gojek…" />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor={`${form}-fee`}>Phí ship (đ)</FieldLabel>
              <Input id={`${form}-fee`} name="fee" type="number" inputMode="numeric" required min={0} step={1000} placeholder="35000" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${form}-shipper-name`}>Tên shipper (nếu có)</FieldLabel>
                <Input id={`${form}-shipper-name`} name="shipper_name" maxLength={100} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${form}-shipper-phone`}>SĐT shipper (nếu có)</FieldLabel>
                <Input id={`${form}-shipper-phone`} name="shipper_phone" type="tel" maxLength={20} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor={`${form}-note`}>Ghi chú</FieldLabel>
              <Textarea id={`${form}-note`} name="note" rows={2} maxLength={500} placeholder="Mã vận đơn…" />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${form}-photo`}>Ảnh đặt ship / chuyển khoản</FieldLabel>
              <ImageFileInput id={`${form}-photo`} form={form} name="photo" label="Ảnh đặt ship" maxSide={PHOTO_SIDE} />
            </Field>
            <Button type="submit">Đặt ship</Button>
          </FieldGroup>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

function ShipDelivered({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  const form = `ship-delivered-${order.id}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Giao thành công</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {order.ship_carrier} đã giao đơn {order.code}
          </DialogTitle>
          <DialogDescription>Ảnh giao hàng được lưu làm bằng chứng.</DialogDescription>
        </DialogHeader>
        <ActionForm id={form} action="shipDelivered" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="order_id" value={order.id} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${form}-photo`}>Ảnh giao hàng</FieldLabel>
              <ImageFileInput id={`${form}-photo`} form={form} name="photo" label="Ảnh giao hàng" maxSide={PHOTO_SIDE} />
            </Field>
            <Button type="submit">Xác nhận giao thành công</Button>
          </FieldGroup>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

function ShipFailed({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ShipFailReason | null>(null);
  const form = `ship-fail-${order.id}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Giao thất bại</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đơn {order.code} giao thất bại</DialogTitle>
        </DialogHeader>
        <ActionForm action="shipFailed" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="order_id" value={order.id} />
          <FieldGroup>
            <FieldSet>
              <FieldLegend variant="label">Lý do</FieldLegend>
              {SHIP_FAIL_REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="reason" value={r} required className="size-4 accent-primary" onChange={() => setReason(r)} />
                  {SHIP_FAIL_REASON_LABEL[r]}
                </label>
              ))}
            </FieldSet>
            <Field>
              <FieldLabel htmlFor={`${form}-note`}>{reason === "other" ? "Ghi chú (bắt buộc)" : "Ghi chú"}</FieldLabel>
              <Textarea id={`${form}-note`} name="note" rows={2} required={reason === "other"} maxLength={500} />
            </Field>
            <Button type="submit" variant="destructive">
              Xác nhận thất bại
            </Button>
          </FieldGroup>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
