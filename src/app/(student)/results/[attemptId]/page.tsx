import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ChevronRight } from "lucide-react";

import { RetakePanel } from "@/components/retake-panel";
import { ReviewQuestionCard } from "@/components/review-question";
import { Badge, DataRow } from "@/components/ui/primitives";
import { requireStudent } from "@/lib/auth";
import {
  formatDateTime,
  formatDuration,
  formatScore,
  lessonPath,
  percentage,
  type UiLocale,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { AttemptReview } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ResultPage({
  params,
  searchParams,
}: PageProps<"/results/[attemptId]">) {
  const { attemptId } = await params;
  const { submitted } = await searchParams;

  const supabase = await createClient();

  /*
   * كل بيانات هذه الصفحة تأتي من دالة واحدة على السيرفر. هي التي تقرر ماذا
   * يُرسل: إن كان المدرّس لم يفعّل إظهار الإجابات، تصل الحقول السرّية بقيمة
   * null من قاعدة البيانات نفسها ولا تُرسل أصلاً إلى المتصفح.
   */
  const { data, error } = await supabase.rpc("get_attempt_review", {
    p_attempt_id: attemptId,
  });

  if (error || !data) notFound();

  const review = data as AttemptReview;
  const { attempt, exam, questions } = review;

  await supabase.rpc("mark_feedback_seen", { p_attempt_id: attemptId });

  const graded = attempt.status === "graded";
  const earned = Number(attempt.auto_score ?? 0) + Number(attempt.manual_score ?? 0);

  /*
   * درجة الموضوعي تُعرض فور التسليم لأنها صُحّحت آلياً في نفس اللحظة، ولا
   * علاقة لها بمفتاح "إظهار الإجابات": المجموع لا يقول أي سؤال أصاب فيه
   * الطالب وأيّه أخطأ. صواب كل سؤال على حدة يبقى محجوباً في قاعدة البيانات
   * نفسها حتى يفتح المدرّس المفتاح.
   *
   * المقاما‌ن يُحسبان من درجات الأسئلة الواصلة في نفس الحمولة، فلا حاجة
   * لاستعلام إضافي.
   */
  const essayQuestions = questions.filter((q) => q.type === "essay");
  const objectiveQuestions = questions.filter((q) => q.type !== "essay");

  const objectiveTotal = objectiveQuestions.reduce((s, q) => s + Number(q.points), 0);
  const essayTotal = essayQuestions.reduce((s, q) => s + Number(q.points), 0);

  const essayCount = essayQuestions.length;
  const essayPending = attempt.manual_score === null;
  const aiGraded = essayQuestions.some((question) => question.grade_source === "ai");

  const sessionUser = await requireStudent();
  const locale: UiLocale = sessionUser.profile.track === "en" ? "en" : "ar";
  const en = locale === "en";

  let retake: { left: number; examOpen: boolean } | null = null;
  if (exam.kind !== "bank") {
    const [ownRes, accessRes, leftRes, openRes] = await Promise.all([
      supabase
        .from("exam_attempts")
        .select("voided_at")
        .eq("id", attempt.id)
        .maybeSingle(),
      supabase.rpc("can_access_exam", { p_exam_id: exam.id }),
      supabase.rpc("extra_attempts_left", { p_exam_id: exam.id }),
      supabase.from("exams").select("is_open").eq("id", exam.id).maybeSingle(),
    ]);
    const rawLeft = leftRes.data;
    const left = typeof rawLeft === "number" ? rawLeft : Number(rawLeft);
    if (
      !ownRes.error &&
      ownRes.data != null &&
      ownRes.data.voided_at == null &&
      accessRes.data === true &&
      !leftRes.error &&
      rawLeft != null &&
      Number.isInteger(left) &&
      left >= 0
    ) {
      retake = { left, examOpen: openRes.data?.is_open === true };
    }
  }

  return (
    <>
      <Link
        href="/results"
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"
      >
        <ChevronRight className="size-4 ltr:rotate-180" strokeWidth={1.5} />
        {en ? "Results" : "النتائج"}
      </Link>

      {submitted === "1" ? (
        <div className="card mb-5 flex items-start gap-3 px-4 py-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ink-3" strokeWidth={1.5} />
          <div>
            <p className="text-sm font-medium text-ink">{en ? "Submitted" : "تم التسليم"}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-2">
              {essayCount > 0
                ? graded
                  ? aiGraded
                    ? en
                      ? "Marked. The written questions were marked automatically, and your teacher can still review them."
                      : "اتصحح. المقالي اتظبط تلقائي، والمدرّس يقدر يراجعه بعدين."
                    : en
                      ? "Fully marked. Your score is below."
                      : "اتصحح بالكامل. درجتك تحت."
                  : en
                    ? "The short questions are marked already. The written questions are with your teacher, and the marks and notes will show up here."
                    : "الأسئلة الموضوعية اتصححت على طول، والأسئلة المقالية عند المدرّس دلوقتي وهتوصلك درجتها والملاحظات عليها هنا."
                : en
                  ? "Fully marked. Your score is below."
                  : "اتصحح بالكامل. درجتك تحت."}
            </p>
          </div>
        </div>
      ) : null}

      <div className="mb-6">
        <p className="text-xs text-ink-3">
          {lessonPath(review.chapter_position, review.lesson_position, review.lesson_kind, review.chapter_kind, locale)}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold text-ink sm:text-2xl">{exam.title}</h1>
          {graded ? (
            <Badge tone="ok">{en ? "Marked" : "تم التصحيح"}</Badge>
          ) : (
            <Badge tone="wait">{en ? "Waiting to be marked" : "بانتظار التصحيح"}</Badge>
          )}
          {aiGraded ? (
            <Badge tone="wait">{en ? "Written questions marked by AI" : "المقالي اتظبط بالذكاء الاصطناعي"}</Badge>
          ) : null}
          {attempt.exceeded_duration ? <Badge tone="muted">{en ? "Over time" : "تجاوز الوقت"}</Badge> : null}
        </div>
      </div>

      <div className="card mb-8 px-4 py-2 sm:px-5">
        <div className="divide-y-[0.5px] divide-line">
          <DataRow label={en ? "Final score" : "الدرجة النهائية"}>
            {graded ? (
              <>
                {formatScore(earned, attempt.total_points, locale)}{" "}
                <span className="text-ink-2">
                  ({percentage(earned, attempt.total_points)})
                </span>
              </>
            ) : (
              <span className="font-normal text-ink-2">
                {en ? "It will be complete after the written questions are marked" : "هتكتمل بعد تصحيح المقالي"}
              </span>
            )}
          </DataRow>

          {objectiveQuestions.length > 0 ? (
            <DataRow label={en ? "Short questions" : "الأسئلة الموضوعية"}>
              {formatScore(attempt.auto_score ?? 0, objectiveTotal, locale)}
            </DataRow>
          ) : null}

          {essayCount > 0 ? (
            <DataRow label={en ? "Written questions" : "الأسئلة المقالية"}>
              {essayPending ? (
                <Badge tone="wait">{en ? "Waiting to be marked" : "بانتظار التصحيح"}</Badge>
              ) : (
                formatScore(attempt.manual_score, essayTotal, locale)
              )}
            </DataRow>
          ) : null}

          <DataRow label={en ? "Submitted" : "وقت التسليم"}>{formatDateTime(attempt.submitted_at, locale)}</DataRow>
          <DataRow label={en ? "Time spent" : "الوقت المستغرق"}>
            {formatDuration(attempt.time_spent_seconds, locale)}
            {exam.duration_minutes ? (
              <span className="text-ink-3">
                {en ? ` · limit ${exam.duration_minutes} min` : ` · المدة ${exam.duration_minutes} دقيقة`}
              </span>
            ) : null}
          </DataRow>
        </div>
      </div>

      {retake ? (
        <RetakePanel
          examId={exam.id}
          left={retake.left}
          examOpen={retake.examOpen}
          locale={locale}
        />
      ) : null}

      <ol className="flex flex-col gap-4">
        {questions.map((question, index) => (
          <ReviewQuestionCard
            key={question.id}
            question={question}
            index={index}
            attemptId={attempt.id}
            locale={locale}
          />
        ))}
      </ol>
    </>
  );
}
