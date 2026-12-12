import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ZaloCodeForm } from "./ZaloCodeForm";

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto max-w-sm p-4 pt-16">
      <PageTitle>Đặt mật khẩu</PageTitle>
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Nhận mã qua Zalo</CardTitle>
            <CardDescription>Nhập số điện thoại nhân viên. Mã 6 số được gửi vào Zalo của số đó.</CardDescription>
          </CardHeader>
          <CardContent>
            <ZaloCodeForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hoặc nhận link qua email</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action="requestReset">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="reset-email">Email</FieldLabel>
                  <Input id="reset-email" name="email" type="email" required autoComplete="username" />
                </Field>
                <Button type="submit" variant="outline" className="w-full">
                  Gửi link đặt lại mật khẩu
                </Button>
              </FieldGroup>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
      <Link href="/login" className="mt-4 inline-block text-sm text-muted-foreground hover:text-foreground">
        ‹ Quay lại đăng nhập
      </Link>
    </main>
  );
}
