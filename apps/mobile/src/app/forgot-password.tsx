import { Link, Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Card, Field, Muted, Notice, Screen, Title, colors } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction } from "@/lib/mutation";
import { sendCode, setPassword, useSession, verifyCode, type Session } from "@/lib/session";

/** Matches Supabase Auth's sms max_frequency (supabase/config.toml), so a resend is never refused. */
const RESEND_SECONDS = 60;

type Step = { at: "phone" } | { at: "code"; sentAt: number } | { at: "password"; session: Session };

/** First sign-in or forgotten password: phone → 6-digit Zalo code → new password. Email link as a fallback. */
export default function ForgotPassword() {
  const [step, setStep] = useState<Step>({ at: "phone" });
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPasswordText] = useState("");
  const [confirm, setConfirm] = useState("");
  const [shown, setShown] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [email, setEmail] = useState("");
  const reset = useAction(() => api.auth["forgot-password"].$post({ json: { email: email.trim() } }));
  const { session } = useSession();

  useEffect(() => {
    if (step.at !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step.at]);
  const wait = step.at === "code" ? Math.max(0, RESEND_SECONDS - Math.floor((now - step.sentAt) / 1000)) : 0;

  if (session) return <Redirect href="/" />;

  const run = async (work: () => Promise<void>) => {
    setPending(true);
    setResult(null);
    try {
      await work();
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message });
    } finally {
      setPending(false);
    }
  };
  const send = () =>
    run(async () => {
      const message = await sendCode(phone);
      const at = Date.now();
      setNow(at);
      setStep({ at: "code", sentAt: at });
      setResult({ ok: true, text: message });
    });

  return (
    <Screen safeTop>
      <Title>Đặt mật khẩu</Title>
      <Card>
        {step.at === "phone" && (
          <>
            <Muted>Nhập số điện thoại nhân viên. Mã 6 số được gửi vào Zalo của số đó.</Muted>
            <Field label="Số điện thoại" testID="otp-phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
            <Button label="Gửi mã qua Zalo" size="lg" testID="otp-send" onPress={send} pending={pending} />
          </>
        )}
        {step.at === "code" && (
          <>
            <Field label="Mã 6 số trong tin nhắn Zalo" testID="otp-code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} autoFocus />
            <Button
              label="Xác nhận"
              size="lg"
              testID="otp-verify"
              pending={pending}
              onPress={() => run(async () => setStep({ at: "password", session: await verifyCode(phone, code) }))}
            />
            <Button label={wait > 0 ? `Gửi lại mã (${wait}s)` : "Gửi lại mã"} variant="ghost" size="sm" disabled={pending || wait > 0} onPress={send} />
            <Button label="Đổi số điện thoại" variant="ghost" size="sm" onPress={() => (setStep({ at: "phone" }), setResult(null))} />
          </>
        )}
        {step.at === "password" && (
          <>
            <Muted>Tối thiểu 8 ký tự.</Muted>
            <Field label="Mật khẩu mới" testID="new-password" value={password} onChangeText={setPasswordText} secureTextEntry={!shown} autoComplete="new-password" />
            <Field label="Nhập lại mật khẩu" testID="new-confirm" value={confirm} onChangeText={setConfirm} secureTextEntry={!shown} autoComplete="new-password" />
            <Button label={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"} variant="ghost" size="sm" onPress={() => setShown(!shown)} />
            <Button label="Lưu mật khẩu" size="lg" testID="new-submit" pending={pending} onPress={() => run(() => setPassword(step.session, password, confirm))} />
          </>
        )}
        <Notice result={result} />
      </Card>
      {step.at === "phone" && (
        <Card>
          <Muted>Hoặc nhận link đặt lại mật khẩu qua email.</Muted>
          <Field label="Email" testID="reset-email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <Button label="Gửi link qua email" variant="outline" testID="reset-submit" onPress={() => reset.run()} pending={reset.pending} />
          <Notice result={reset.result} />
        </Card>
      )}
      <Link href="/login" style={{ color: colors.primary, textAlign: "center", paddingVertical: 8 }}>
        Quay lại đăng nhập
      </Link>
    </Screen>
  );
}
