import Link from "next/link";

import { LandingField } from "@/app/landing-field";
import { AuthShell } from "@/components/auth-shell";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = { title: "نسيت كلمة السر · منصة البرمجة" };

export default async function ForgotPasswordPage({
  searchParams,
}: PageProps<"/forgot-password">) {
  const params = await searchParams;
  const linkExpired = params.error === "link";

  return (
    <div className="relative min-h-dvh">
      <LandingField tone="light" />
      <AuthShell
        title="نسيت كلمة السر"
        quietTitle
        subtitle="اكتب الإيميل اللي سجلت بيه، وهنبعتلك لينك تختار بيه كلمة سر جديدة"
        footer={
          <>
            افتكرتها؟{" "}
            <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
              سجّل الدخول
            </Link>
          </>
        }
      >
        <ForgotPasswordForm linkExpired={linkExpired} />
      </AuthShell>
    </div>
  );
}
