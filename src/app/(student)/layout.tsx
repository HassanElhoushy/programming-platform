import { AppShell } from "@/components/app-shell";
import { MotionBackdrop } from "@/components/motion-backdrop";
import { requireStudent } from "@/lib/auth";
import { brand, englishShellMetadata } from "@/lib/brand";
import type { UiLocale } from "@/lib/format";
import { motionBackgroundEnabled } from "@/lib/motion-background";
import { studentNav } from "@/lib/student-nav";

export async function generateMetadata() {
  const session = await requireStudent();
  if (session.profile.track !== "en") return {};
  return englishShellMetadata();
}

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  const session = await requireStudent();
  const locale: UiLocale = session.profile.track === "en" ? "en" : "ar";
  const motion = await motionBackgroundEnabled();
  const items = studentNav(locale);

  return (
    <div lang={locale === "en" ? "en" : "ar"} dir={locale === "en" ? "ltr" : "rtl"} className="relative min-h-dvh">
      <MotionBackdrop enabled={motion} hideWhileSolving />
      <AppShell
        items={items}
        userName={session.profile.full_name}
        homeHref="/dashboard"
        wordmark={locale === "en" ? brand.en.short : brand.ar.short}
        wordmarkTitle={locale === "en" ? brand.en.full : brand.ar.full}
        signOutLabel={locale === "en" ? "Sign out" : "تسجيل الخروج"}
        navLabel={locale === "en" ? "Main" : "التنقل الرئيسي"}
        locale={locale}
      >
        {children}
      </AppShell>
    </div>
  );
}
