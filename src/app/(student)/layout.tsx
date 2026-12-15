import { AppShell } from "@/components/app-shell";
import { MotionBackdrop } from "@/components/motion-backdrop";
import { requireStudent } from "@/lib/auth";
import type { UiLocale } from "@/lib/format";
import { motionBackgroundEnabled } from "@/lib/motion-background";
import { canUseStudyAssistant } from "@/lib/study/access";
import { studyAssistantConfigured } from "@/lib/study/config";
import { studentNav } from "@/lib/study/nav";

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  const session = await requireStudent();
  const locale: UiLocale = session.profile.track === "en" ? "en" : "ar";
  const motion = await motionBackgroundEnabled();
  const items = studentNav(
    locale,
    canUseStudyAssistant(session.profile, studyAssistantConfigured()),
  );

  return (
    <div lang={locale === "en" ? "en" : "ar"} dir={locale === "en" ? "ltr" : "rtl"} className="relative min-h-dvh">
      <MotionBackdrop enabled={motion} hideWhileSolving />
      <AppShell
        items={items}
        userName={session.profile.full_name}
        homeHref="/dashboard"
        wordmark={locale === "en" ? "Programming" : "منصة البرمجة"}
        signOutLabel={locale === "en" ? "Sign out" : "تسجيل الخروج"}
        navLabel={locale === "en" ? "Main" : "التنقل الرئيسي"}
      >
        {children}
      </AppShell>
    </div>
  );
}
