"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** "Gán cho nhân viên": an existing staff member (who signs in by email today) also signs in with this Zalo account. */
export function LinkZaloDialog({ zalo, staff }: { zalo: { id: string; name: string }; staff: { id: number; label: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Gán cho nhân viên
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gán Zalo {zalo.name}</DialogTitle>
          <DialogDescription>Nhân viên được chọn đăng nhập được bằng Zalo này, vẫn giữ email và mật khẩu cũ.</DialogDescription>
        </DialogHeader>
        <ActionForm action="linkZalo" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="zalo_user_id" value={zalo.id} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="link-zalo-staff">Nhân viên</FieldLabel>
              <NativeSelect id="link-zalo-staff" name="id" required defaultValue="" className="w-full">
                <NativeSelectOption value="" disabled>
                  Chọn nhân viên
                </NativeSelectOption>
                {staff.map((s) => (
                  <NativeSelectOption key={s.id} value={s.id}>
                    {s.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Button type="submit">Gán</Button>
          </FieldGroup>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
