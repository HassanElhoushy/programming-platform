import Link from "next/link";
import { ChevronLeft, Users } from "lucide-react";

import { setAssistantRoleAction } from "@/app/actions/admin-students";
import { SchoolYearForm } from "./school-year-form";
import { ActionButton } from "@/components/action-button";
import { Badge, EmptyState, PageHeader, QueryError, SectionTitle } from "@/components/ui/primitives";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { readSchoolYear } from "@/lib/school-year";
import { createClient } from "@/lib/supabase/server";
import type { UserStatus } from "@/lib/types";

export const metadata = { title: "الطلاب · لوحة المدرّس" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "all", label: "الكل" },
  { key: "pending", label: "بانتظار الموافقة" },
  { key: "active", label: "مفعّل" },
  { key: "blocked", label: "موقوف" },
] as const;

const STATUS_BADGE: Record<UserStatus, { tone: "ok" | "wait" | "bad"; label: string }> = {
  active: { tone: "ok", label: "مفعّل" },
  pending: { tone: "wait", label: "بانتظار الموافقة" },
  blocked: { tone: "bad", label: "موقوف" },
};

export default async function StudentsPage({
  searchParams,
}: PageProps<"/admin/students">) {
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const schoolYearPromise = isAdmin ? readSchoolYear() : Promise.resolve(null);
  const { filter } = await searchParams;
  const active = typeof filter === "string" ? filter : "all";

  const supabase = await createClient();

  let query = supabase
    .from("profiles")
    .select("id, full_name, phone, status, full_access, track, created_at, last_seen_at")
    .eq("role", "student")
    .order("created_at", { ascending: false });

  if (active !== "all") {
    query = query.eq("status", active);
  }

  const [studentsRes, assistantsRes, schoolYear] = await Promise.all([
    query,
    isAdmin
      ? supabase
          .from("profiles")
          .select("id, full_name, phone, last_seen_at")
          .eq("role", "assistant")
          .order("full_name")
      : Promise.resolve({ data: [], error: null }),
    schoolYearPromise,
  ]);

  if (studentsRes.error || assistantsRes.error) {
    return (
      <>
        <PageHeader title="الطلاب" subtitle="الحسابات المسجّلة وصلاحياتها" />
        <QueryError message={studentsRes.error?.message ?? assistantsRes.error?.message} />
      </>
    );
  }

  const students = studentsRes.data ?? [];
  const assistants = assistantsRes.data ?? [];

  return (
    <>
      <PageHeader
        title="الطلاب"
        subtitle={
          isAdmin
            ? "الحسابات المسجّلة وصلاحياتها"
            : "فعّل الباقة من صفحة الطالب، والتصحيح من تبويب التصحيح"
        }
      />

      {isAdmin && schoolYear?.error ? (
        <p className="mb-8 text-sm leading-relaxed text-ink-2">
          مش قادرين نقرأ آخر يوم في السنة. لو ملف الترحيل لسه متطبقش، شغّله الأول.
        </p>
      ) : null}
      {isAdmin && schoolYear && !schoolYear.error ? (
        <SchoolYearForm endsOn={schoolYear.endsOn} />
      ) : null}

      {isAdmin ? (
        <section className="mb-8">
          <SectionTitle>المساعدون</SectionTitle>
          {assistants.length === 0 ? (
            <p className="text-sm leading-relaxed text-ink-3">
              لسه مفيش مساعد. افتح صفحة طالب واختر «خلّيه مساعد». هيشوف الطلبة
              والتصحيح، ويقدر يصحّح المقالي. مش هيقدر يعدّل الدروس ولا يغيّر
              وضع الموافقة التلقائية.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {assistants.map((assistant) => (
                <div
                  key={assistant.id}
                  className="card flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {assistant.full_name}
                    </p>
                    <p dir="ltr" className="tnum mt-0.5 text-right text-xs text-ink-3">
                      {assistant.phone}
                    </p>
                    <p className="tnum mt-1 text-xs text-ink-3">
                      {assistant.last_seen_at
                        ? `آخر دخول ${formatDateTime(assistant.last_seen_at)}`
                        : "ما دخلش بعد"}
                    </p>
                  </div>
                  <ActionButton
                    action={setAssistantRoleAction.bind(null, assistant.id, false)}
                    className="btn btn-secondary text-xs"
                    confirm="هيترجع حساب طالب موقوف، ومش هيقدر يفتح صفحة الطلبة ولا المحتوى. لو حابب تفعّله كطالب بعد كده، افتح صفحته وفعّل الباقة. درجاته هتفضل محفوظة."
                  >
                    ارجعه طالب
                  </ActionButton>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex min-w-max items-center gap-1">
          {FILTERS.map((option) => (
            <Link
              key={option.key}
              href={
                option.key === "all"
                  ? "/admin/students"
                  : `/admin/students?filter=${option.key}`
              }
              className={
                active === option.key
                  ? "rounded-[6px] bg-accent-bg px-3 py-1.5 text-sm font-medium text-accent"
                  : "rounded-[6px] px-3 py-1.5 text-sm text-ink-2 hover:text-ink"
              }
            >
              {option.label}
            </Link>
          ))}
        </div>
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="مفيش طلبة في القائمة دي"
          hint={
            isAdmin
              ? "الطلبة بيسجّلوا بنفسهم من صفحة التسجيل، وبيظهروا هنا بانتظار موافقتك."
              : "الطلبة بيسجّلوا بنفسهم، وبيظهروا هنا بانتظار تفعيل الباقة."
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {students.map((student) => {
            const badge = STATUS_BADGE[student.status as UserStatus];
            const lastSeen = student.last_seen_at;

            return (
              <Link
                key={student.id}
                href={`/admin/students/${student.id}`}
                className="card card-hover flex items-center gap-3 px-4 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {student.full_name}
                  </p>
                  <p dir="ltr" className="tnum mt-0.5 text-right text-xs text-ink-3">
                    {student.phone}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {student.full_access ? (
                      <Badge tone="accent">كل الصلاحيات</Badge>
                    ) : null}
                    <Badge tone="muted">{student.track === "en" ? "لغات" : "عربي"}</Badge>
                    <span className="tnum text-xs text-ink-3">
                      سجّل {formatDate(student.created_at)}
                      {lastSeen
                        ? ` · آخر دخول ${formatDateTime(lastSeen)}`
                        : " · ما دخلش بعد"}
                    </span>
                  </div>
                </div>

                <ChevronLeft className="size-4 shrink-0 text-ink-3" strokeWidth={1.5} />
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
