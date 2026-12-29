import Link from "next/link";

import { AuthShell } from "@/components/auth-shell";

export default function NotFound() {
  return (
    <div className="relative min-h-dvh bg-page">
      <AuthShell title="الصفحة مش موجودة" quietTitle>
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm leading-relaxed text-ink-2">
            الرابط ده مش موجود. ارجع للصفحة الرئيسية أو سجّل دخولك.
          </p>
          <Link href="/" className="btn btn-primary">
            الصفحة الرئيسية
          </Link>
          <Link href="/login" className="btn btn-secondary">
            تسجيل الدخول
          </Link>
        </div>
      </AuthShell>
    </div>
  );
}
