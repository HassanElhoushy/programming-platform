import { AppShell } from "@/components/app-shell";
import { MotionBackdrop } from "@/components/motion-backdrop";
import { requireStaff } from "@/lib/auth";
import { motionBackgroundEnabled } from "@/lib/motion-background";

const NAV = [
  { href: "/admin", label: "نظرة عامة" },
  // صفحة الامتحان تُفتح من داخل الدرس، فتبقى "المحتوى" هي التبويب النشط فيها
  { href: "/admin/content", label: "المحتوى", alsoUnder: ["/admin/exams"] },
  { href: "/admin/bank", label: "بنك الأسئلة" },
  { href: "/admin/grading", label: "التصحيح" },
  { href: "/admin/students", label: "الطلاب" },
];

const ASSISTANT_NAV = [
  { href: "/admin/grading", label: "التصحيح" },
  { href: "/admin/students", label: "الطلاب" },
];

/**
 * المدرّس يشوف اللوحة كلها. المساعد يشوف التصحيح والطلبة.
 * المحتوى والبنك جوه (teacher) وبتستدعي requireAdmin،
 * ففتح رابطهم مباشرة يرجّع المساعد لقائمة الطلبة.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const motion = await motionBackgroundEnabled();

  return (
    <div className="relative min-h-dvh">
      <MotionBackdrop enabled={motion} />
      <AppShell
        items={isAdmin ? NAV : ASSISTANT_NAV}
        userName={session.profile.full_name}
        homeHref={isAdmin ? "/admin" : "/admin/students"}
      >
        {children}
      </AppShell>
    </div>
  );
}
