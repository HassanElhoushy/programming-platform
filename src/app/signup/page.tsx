import Link from "next/link";

import { AuthShell } from "@/components/auth-shell";

import { SignupForm } from "./signup-form";

export const metadata = { title: "انشئ حساب جديد" };

export default function SignupPage() {
  return (
    <div className="relative min-h-dvh bg-page">
      <AuthShell
        title="انشئ حساب جديد"
        quietTitle
        subtitle="بعد التسجيل هيراجع المدرّس حسابك ويفتح لك المحتوى"
        footer={
          <>
            عندك حساب بالفعل؟{" "}
            <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
              سجّل الدخول
            </Link>
          </>
        }
      >
      <SignupForm />
    </AuthShell>
    </div>
  );
}
