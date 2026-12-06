import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { DeliveryOptions } from "@noodle/core/orders";

/** "Ngày giao" for every order form; blank sends the default (next morning). Field name matches lib/mutations' contact(fd). */
export function DeliveryDateField({ id, options, error }: { id: string; options: DeliveryOptions; error?: string }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={`${id}-delivery-date`}>Ngày giao (không bắt buộc)</FieldLabel>
      <Input
        id={`${id}-delivery-date`}
        name="delivery_date"
        type="date"
        min={options.min}
        max={options.max}
        aria-invalid={!!error || undefined}
        className="w-auto"
      />
      <FieldDescription>{options.hint}. Hàng rời kho HCM sáng ngày giao.</FieldDescription>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
