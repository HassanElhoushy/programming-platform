import Link from "next/link";

import { LandingField } from "@/app/landing-field";
import { AuthShell } from "@/components/auth-shell";
import { FormError } from "@/components/ui/primitives";
import { getAuthUser, getSessionUser } from "@/lib/auth";

import { ResetPasswordForm } from "./reset-password-form";

export const metadata = { title: "كلمة سر جديدة" };

export default async function ResetPasswordPage() {
  const session = await getSessionUser();
  const user = session ?? (await getAuthUser());
  // مسار اللغات اتجاهه من الشمال، زي باقي صفحاته. النص عربي في الحالتين.
  const en = session?.profile.track === "en";

  return (
    <div className="relative min-h-dvh" lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"}>
      <LandingField tone="light" />
      <AuthShell
        title="كلمة سر جديدة"
        quietTitle
        locale={en ? "en" : "ar"}
        subtitle={user ? "اكتب كلمة السر الجديدة مرتين" : undefined}
        footer={
          <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
            سجّل الدخول
          </Link>
        }
      >
        {user ? (
          <ResetPasswordForm />
        ) : (
          <div className="flex flex-col gap-4">
            <FormError>الرابط خلّص أو اتستخدم قبل كده. اطلب واحد جديد.</FormError>
            <Link href="/forgot-password" className="btn btn-primary">
              اطلب لينك جديد
            </Link>
          </div>
        )}
      </AuthShell>
    </div>
  );
}
