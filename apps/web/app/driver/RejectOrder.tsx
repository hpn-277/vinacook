"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Hands a waiting order back to the manager (POST /driver/orders/:id/return) with a reason. */
export function RejectOrder({ orderId, code }: { orderId: number; code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full text-destructive">
          Từ chối đơn
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Từ chối đơn {code}</DialogTitle>
          <DialogDescription>Đơn quay về quản lý để giao cho tài xế khác.</DialogDescription>
        </DialogHeader>
        <ActionForm action="returnOrder" className="flex flex-col gap-3" onSuccess={() => setOpen(false)}>
          <input type="hidden" name="order_id" value={orderId} />
          <Input name="reason" required maxLength={500} placeholder="Lý do từ chối" aria-label={`Lý do từ chối ${code}`} className="h-11" />
          <Button variant="destructive" className="h-11">
            Từ chối đơn
          </Button>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
