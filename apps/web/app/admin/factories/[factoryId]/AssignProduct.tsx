"use client";

import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Option = { id: number; name: string; factory: string };

/** Moves a product made elsewhere to this factory. */
export function AssignProduct({ factoryId, options }: { factoryId: number; options: Option[] }) {
  if (options.length === 0) return null;
  return (
    <ActionForm action="assignProductToFactory" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="factory_id" value={factoryId} />
      <NativeSelect name="product_id" aria-label="Sản phẩm chuyển về xưởng này" required defaultValue="" className="min-w-0 flex-1">
        <NativeSelectOption value="" disabled>
          Chọn sản phẩm của xưởng khác…
        </NativeSelectOption>
        {options.map((p) => (
          <NativeSelectOption key={p.id} value={p.id}>
            {p.name} ({p.factory})
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button type="submit" variant="outline">
        Chuyển về xưởng này
      </Button>
    </ActionForm>
  );
}
