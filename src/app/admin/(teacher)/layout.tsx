import type { ReactNode } from "react";

import { requireAdmin } from "@/lib/auth";

/**
 * كل صفحات لوحة المدرّس غير /admin/students.
 * المساعد يوصل للرابط مباشرة فيتحوّل لقائمة الطلبة، قبل ما الصفحة تقرأ حاجة.
 */
export default async function TeacherLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return children;
}
