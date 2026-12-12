"use client";

import { useEffect, useState, useTransition } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { submit } from "@/lib/mutations";

/** Matches Supabase Auth's sms max_frequency (supabase/config.toml), so a resend is never refused. */
const RESEND_SECONDS = 60;

/** Phone, then the 6-digit code sent over Zalo; a right code signs in and opens /set-password. */
export function ZaloCodeForm() {
  const [sent, setSent] = useState<{ phone: string; at: number; message?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!sent) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sent]);
  const wait = sent ? Math.max(0, RESEND_SECONDS - Math.floor((now - sent.at) / 1000)) : 0;

  const send = (phone: string) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("phone", phone);
      const result = await submit("otpSend", fd);
      if (!result.ok) return setError(result.error);
      const at = Date.now();
      setNow(at);
      setSent({ phone, at, message: result.message });
      setError(null);
    });

  const errorAlert = error && (
    <Alert variant="destructive" className="mt-2 w-full">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );

  if (!sent) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(String(new FormData(e.currentTarget).get("phone")));
        }}
      >
        <fieldset disabled={pending} className="contents">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="otp-phone">Số điện thoại</FieldLabel>
              <Input id="otp-phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" />
            </Field>
            <Button type="submit" size="lg" className="w-full">
              Gửi mã qua Zalo
            </Button>
          </FieldGroup>
        </fieldset>
        {errorAlert}
      </form>
    );
  }

  return (
    <div>
      {sent.message && (
        <Alert role="status" className="mb-4 border-green-200 bg-green-50 text-green-800">
          <AlertDescription className="text-green-800">{sent.message}</AlertDescription>
        </Alert>
      )}
      <ActionForm action="otpVerify">
        <input type="hidden" name="phone" defaultValue={sent.phone} />
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="otp-code">Mã 6 số trong tin nhắn Zalo</FieldLabel>
            <Input id="otp-code" name="token" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus />
          </Field>
          <Button type="submit" size="lg" className="w-full">
            Xác nhận và đặt mật khẩu
          </Button>
        </FieldGroup>
      </ActionForm>
      <div className="mt-2 flex items-center justify-between">
        <Button type="button" variant="link" className="px-0" onClick={() => setSent(null)}>
          Đổi số điện thoại
        </Button>
        <Button type="button" variant="link" className="px-0" disabled={pending || wait > 0} onClick={() => send(sent.phone)}>
          {wait > 0 ? `Gửi lại mã (${wait}s)` : "Gửi lại mã"}
        </Button>
      </div>
      {errorAlert}
    </div>
  );
}
