"use client";

import { CameraIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { downscale } from "@/lib/downscale";
import { submit, type MutationResult } from "@/lib/mutations";
import { FACTORY_JOB_STEP } from "@noodle/core/domain/status";
import { formatDate } from "@noodle/core/domain/time";

const MAX_SIDE = 1600;
const step = FACTORY_JOB_STEP.producing;

/** "ĐÃ GIAO": a photo of the delivered goods is required; it is downscaled on the device before upload. */
export function DeliverDialog({ date }: { date: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (_prev: MutationResult, fd: FormData): Promise<MutationResult> => {
    const result = await submit("deliverFactoryDay", fd);
    if (result.ok) router.refresh();
    return result;
  }, null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function pick(file: File | undefined) {
    setPhotoError(null);
    if (!file) return;
    try {
      const blob = await downscale(file, MAX_SIDE);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setPhoto(null);
      setPreview(null);
      setPhotoError("Không đọc được ảnh, hãy chụp lại");
    }
  }

  const error = photoError ?? (state && !state.ok ? state.error : null);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="mt-3 h-12 w-full text-base font-bold sm:w-auto" data-testid={`factory-deliver-${date}`}>
          {step.label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đã giao hàng ngày {formatDate(date)}</DialogTitle>
          <DialogDescription>Chụp ảnh hàng đã giao tại kho công ty (bắt buộc).</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData();
            fd.set("date", date);
            if (photo) fd.set("photo", photo, `giao-${date}.jpg`);
            startTransition(() => formAction(fd));
          }}
        >
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed bg-muted/40 px-4 text-center text-sm text-muted-foreground">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local blob preview
              <img src={preview} alt="Ảnh giao hàng" className="max-h-64 w-full object-contain" />
            ) : (
              <>
                <CameraIcon className="size-8" />
                Chụp ảnh hàng đã giao
              </>
            )}
            <input type="file" accept="image/*" capture="environment" aria-label="Ảnh giao hàng" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {preview && <p className="text-center text-xs text-muted-foreground">Bấm vào ảnh để chụp lại</p>}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="h-11">
                Quay lại
              </Button>
            </DialogClose>
            <Button type="submit" className="h-11" disabled={pending}>
              {pending ? "Đang lưu..." : "Xác nhận đã giao"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
