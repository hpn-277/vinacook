import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { DISCOUNT_OPTIONS } from "@noodle/core/domain/money";

type Props = {
  order: { id: number; status: string; payment_status: "paid" | "unpaid"; ship_charge: number };
  customerDiscount: number;
  /** customers.discount: manager, accountant, admin. */
  discount: boolean;
  /** orders.ship_charge: manager, admin. */
  ship: boolean;
};

/** Under "Hàng hóa & giá": the customer's chiết khấu % (for this unpaid order and their next ones) and phí ship thu khách. */
export function OrderCharges({ order, customerDiscount, discount, ship }: Props) {
  const open = order.status !== "cancelled" && order.payment_status === "unpaid";
  if (!discount && !(ship && open)) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-4 border-t pt-3">
      {discount && (
        <ActionForm action="setCustomerDiscount" className="flex items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <Field>
            <FieldLabel htmlFor="customer-discount">Chiết khấu của khách</FieldLabel>
            <NativeSelect id="customer-discount" name="discount_pct" defaultValue={String(customerDiscount)} className="w-28">
              {DISCOUNT_OPTIONS.map((p) => (
                <NativeSelectOption key={p} value={String(p)}>
                  {p}%
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Button type="submit" variant="outline">
            Lưu
          </Button>
        </ActionForm>
      )}
      {ship && open && (
        <ActionForm action="setShipCharge" className="flex items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <Field>
            <FieldLabel htmlFor="ship-charge">Phí ship thu khách (đ)</FieldLabel>
            <Input id="ship-charge" name="ship_charge" type="number" inputMode="numeric" min={0} step={1000} defaultValue={order.ship_charge || ""} placeholder="0" className="w-40" />
          </Field>
          <Button type="submit" variant="outline">
            Lưu
          </Button>
        </ActionForm>
      )}
    </div>
  );
}
