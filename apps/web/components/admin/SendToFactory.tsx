"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Button } from "@/components/ui/button";
import { formatDate } from "@noodle/core/domain/time";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** "Gửi đơn cho xưởng". While the day still has unreviewed orders it explains why it can't send instead of asking to confirm. */
export function SendToFactory({ date, unreviewed, extra = false }: { date: string; unreviewed: number; extra?: boolean }) {
  const [open, setOpen] = useState(false);
  const label = extra ? "Gửi bổ sung cho xưởng" : "Gửi đơn cho xưởng";
  if (unreviewed === 0) {
    return (
      <ActionForm action="closeDay" confirm={extra ? `Gửi bổ sung đơn mới ngày ${formatDate(date)} cho các xưởng?` : `Gửi đơn ngày ${formatDate(date)} cho các xưởng?`}>
        <input type="hidden" name="date" value={date} />
        <Button>{label}</Button>
      </ActionForm>
    );
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Còn {unreviewed} đơn chờ duyệt</AlertDialogTitle>
            <AlertDialogDescription>Duyệt hết đơn (hoặc đánh dấu không hợp lệ) mới gửi được cho xưởng.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Đóng</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Link href={`/admin/orders?date=${date}`}>Xem đơn chờ duyệt</Link>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
