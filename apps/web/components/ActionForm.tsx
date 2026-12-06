"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { submit, type Mutation, type MutationResult } from "@/lib/mutations";

type Props = {
  action: Mutation;
  children: ReactNode;
  className?: string;
  confirm?: string;
  id?: string;
  onSuccess?: () => void;
};

export function ActionForm({ action, children, className, confirm, id, onSuccess }: Props) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (_prev: MutationResult, fd: FormData): Promise<MutationResult> => {
    const result = await submit(action, fd);
    if (result.ok) {
      form.current?.reset();
      if (result.redirect) router.push(result.redirect);
      else router.refresh();
      onSuccess?.();
    }
    return result;
  }, null);
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [asking, setAsking] = useState(false);
  return (
    <form
      ref={form}
      id={id}
      className={className}
      // Not `action=`: React resets the form after an action, wiping inputs when the API refuses. Reset only on success.
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !confirmed.current) {
          setAsking(true);
          return;
        }
        confirmed.current = false;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state && !state.ok && (
        <Alert variant="destructive" className="mt-2 w-full">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state?.ok && state.message && (
        <Alert role="status" className="mt-2 w-full border-green-200 bg-green-50 text-green-800">
          <AlertDescription className="text-green-800">{state.message}</AlertDescription>
        </Alert>
      )}
      {confirm && (
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirm}</AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Quay lại</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  confirmed.current = true;
                  form.current?.requestSubmit();
                }}
              >
                Xác nhận
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </form>
  );
}
