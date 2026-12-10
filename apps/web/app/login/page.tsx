import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { currentStaff } from "@/lib/auth";
import { ROLE_HOME } from "@noodle/core/staff";

const NOTICE: Record<string, { text: string; error?: boolean }> = {
  "link=expired": { text: "Link đã hết hạn hoặc đã được dùng. Bấm “Quên mật khẩu?” để nhận link mới.", error: true },
  "password=set": { text: "Đã đặt mật khẩu nhưng tài khoản chưa được cấp quyền. Liên hệ quản lý." },
  "zalo=pending": { text: "Tài khoản Zalo chưa được cấp quyền. Báo quản lý duyệt, rồi đăng nhập lại bằng Zalo." },
  "zalo=failed": { text: "Đăng nhập Zalo không thành công. Vui lòng thử lại.", error: true },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const staff = await currentStaff();
  if (staff) redirect(ROLE_HOME[staff.role]);
  const sp = await searchParams;
  const notice = Object.entries(NOTICE).find(([key]) => {
    const [k, v] = key.split("=");
    return sp[k] === v;
  })?.[1];
  return (
    <main className="mx-auto max-w-sm p-4 pt-16">
      <PageTitle>Đăng nhập nhân viên</PageTitle>
      {notice && (
        <Alert variant={notice.error ? "destructive" : "default"} className="mb-4">
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="space-y-6">
          {/* A full-page GET, not next/link: the API route redirects off-site to Zalo's login page. */}
          <form action="/api/v1/auth/zalo/start">
            <Button type="submit" size="lg" variant="outline" className="w-full">
              Đăng nhập bằng Zalo
            </Button>
          </form>
          <FieldSeparator>hoặc bằng email</FieldSeparator>
          <ActionForm action="login">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="login-email">Email</FieldLabel>
                <Input id="login-email" name="email" type="email" required autoComplete="username" />
              </Field>
              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel htmlFor="login-password">Mật khẩu</FieldLabel>
                  <Link href="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">
                    Quên mật khẩu?
                  </Link>
                </div>
                <PasswordInput id="login-password" name="password" required autoComplete="current-password" />
              </Field>
              <Button type="submit" size="lg" className="w-full">
                Đăng nhập
              </Button>
            </FieldGroup>
          </ActionForm>
        </CardContent>
      </Card>
    </main>
  );
}
