import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ClipboardCheck } from "lucide-react";

import { AiGradingPanel } from "./ai-panel";
import { Badge, EmptyState, PageHeader, QueryError } from "@/components/ui/primitives";
import { aiAvailability } from "@/lib/ai/config";
import { loadAiGradingMode } from "@/lib/ai/settings";
import { requireStaff } from "@/lib/auth";
import { formatDateTime, formatDuration, lessonPath } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "تصحيح الامتحانات · لوحة المدرّس" };
export const dynamic = "force-dynamic";
/** نداء تصحيح واحد. الدفعة نفسها تسليم بتسليم من المتصفح عشان مهلة الدالة ما تجمعهمش. */
export const maxDuration = 60;

interface ExamRef {
  title: string;
  lessons: { position: number; kind: string; chapters: { position: number; kind: string } | null } | null;
}

interface QueueAttempt {
  id: string;
  submitted_at: string | null;
  time_spent_seconds: number | null;
  exceeded_duration: boolean;
  exams: ExamRef | null;
  profiles: { full_name: string } | null;
}

export default async function GradingPage() {
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const supabase = await createClient();
  const availability = aiAvailability();

  /*
   * لا بد من تسمية المفتاح الأجنبي صراحةً: exam_attempts مرتبط بـ profiles
   * مرتين، عبر student_id وعبر voided_by. وبدون التسمية يرد PostgREST بخطأ
   * PGRST201 بدل البيانات.
   */
  const [queue, review, mode] = await Promise.all([
    supabase
      .from("exam_attempts")
      .select(
        "id, status, submitted_at, time_spent_seconds, exceeded_duration, profiles!exam_attempts_student_id_fkey(full_name), exams(title, lessons(position, kind, chapters(position, kind)))",
      )
      .eq("status", "submitted")
      .is("voided_at", null)
      .order("submitted_at", { ascending: true }),
    supabase
      .from("answers")
      .select(
        "attempt_id, graded_at, exam_attempts!inner(id, status, submitted_at, time_spent_seconds, exceeded_duration, voided_at, profiles!exam_attempts_student_id_fkey(full_name), exams(title, lessons(position, kind, chapters(position, kind))))",
      )
      .eq("grade_source", "ai")
      .limit(500),
    availability === "ready" ? loadAiGradingMode() : Promise.resolve("unavailable" as const),
  ]);
  const { data, error } = queue;

  if (error) {
    return (
      <>
        <PageHeader
          title="تصحيح الامتحانات"
          subtitle="التسليمات اللي فيها أسئلة مقالية لسه ما اتصححتش"
        />
        <QueryError message={error.message} />
      </>
    );
  }

  const attempts = (data ?? []) as unknown as QueueAttempt[];
  const reviewById = new Map<string, QueueAttempt & { graded_at: string | null }>();
  if (!review.error) {
    for (const row of review.data ?? []) {
      const attempt = row.exam_attempts as unknown as (QueueAttempt & { voided_at: string | null }) | null;
      if (!attempt || attempt.voided_at || reviewById.has(attempt.id)) continue;
      reviewById.set(attempt.id, { ...attempt, graded_at: row.graded_at });
    }
  }
  const reviews = [...reviewById.values()].sort((a, b) =>
    (a.submitted_at ?? "").localeCompare(b.submitted_at ?? ""),
  );
  const migrationMissing = availability === "ready" && mode === "unavailable";
  const readyForApproval = new Set<string>();
  const attemptIds = attempts.map((attempt) => attempt.id);
  if (attemptIds.length > 0) {
    const suggestions = await supabase
      .from("ai_grade_suggestions")
      .select("attempt_id")
      .in("attempt_id", attemptIds);
    if (!suggestions.error) {
      for (const row of suggestions.data ?? []) readyForApproval.add(row.attempt_id);
    }
  }

  return (
    <>
      <PageHeader
        title="تصحيح الامتحانات"
        subtitle="المقالي بيتصحح أول ما الطالب يسلّم. اللي مستنيك توافق عليه، واللي الذكاء الاصطناعي نشره ولسه ما راجعتوش"
      />

      {availability !== "off" ? (
        <AiGradingPanel
          mode={mode === "suggest" ? "suggest" : "auto"}
          migrationMissing={migrationMissing}
          incomplete={availability === "incomplete"}
          attemptIds={attempts.map((attempt) => attempt.id)}
          allowModeSwitch={isAdmin}
        />
      ) : null}

      {review.error && availability === "ready" && !migrationMissing ? (
        <QueryError message={review.error.message} />
      ) : null}

      {reviews.length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-1 text-sm font-semibold text-ink">تصحيح بالذكاء الاصطناعي بانتظار مراجعتك</h2>
          <p className="mb-3 text-xs leading-relaxed text-ink-3">
            الدرجة وصلت للطالب. افتح التسليم، عدّل لو محتاج، واحفظ. الحفظ بيعتمد الدرجة
            وبيشيل التسليم من القائمة دي.
          </p>
          <div className="flex flex-col gap-2">
            {reviews.map((attempt) => (
              <AttemptLink
                key={attempt.id}
                attempt={attempt}
                badge={<Badge tone="wait">لسه ما اتراجعش</Badge>}
              />
            ))}
          </div>
        </section>
      ) : null}

      {attempts.length === 0 && reviews.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="مفيش حاجة محتاجة تصحيح"
          hint="كل التسليمات اتصححت. أي تسليم جديد فيه سؤال مقالي هيظهر هنا."
        />
      ) : attempts.length > 0 ? (
        <section>
          {reviews.length > 0 ? (
            <h2 className="mb-3 text-sm font-semibold text-ink">لسه ما اتصححتش</h2>
          ) : null}
          <div className="flex flex-col gap-2">
            {attempts.map((attempt) => (
              <AttemptLink
                key={attempt.id}
                attempt={attempt}
                badge={
                  readyForApproval.has(attempt.id) ? (
                    <Badge tone="accent">جاهز للموافقة</Badge>
                  ) : (
                    <Badge tone="wait">بانتظار التصحيح</Badge>
                  )
                }
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function AttemptLink({
  attempt,
  badge,
}: {
  attempt: QueueAttempt;
  badge: ReactNode;
}) {
  const exam = attempt.exams;
  // فتح التسليم ممكن يبدأ تصحيح المقالي، فالتجهيز المسبق متقفل.
  return (
    <Link
      href={`/admin/grading/${attempt.id}`}
      prefetch={false}
      className="card card-hover flex items-center gap-3 px-4 py-3.5"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{attempt.profiles?.full_name}</p>
        <p className="mt-0.5 truncate text-xs text-ink-3">
          {lessonPath(
            exam?.lessons?.chapters?.position ?? 0,
            exam?.lessons?.position ?? 0,
            exam?.lessons?.kind,
            exam?.lessons?.chapters?.kind,
          )}{" "}
          · {exam?.title}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {badge}
          {attempt.exceeded_duration ? <Badge tone="muted">تجاوز الوقت</Badge> : null}
          <span className="tnum text-xs text-ink-3">
            {formatDuration(attempt.time_spent_seconds)} · {formatDateTime(attempt.submitted_at)}
          </span>
        </div>
      </div>
      <ChevronLeft className="size-4 shrink-0 text-ink-3" strokeWidth={1.5} />
    </Link>
  );
}
