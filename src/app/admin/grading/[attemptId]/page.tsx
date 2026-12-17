import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { GradingForm } from "./grading-form";
import { OverrideScore } from "./override-score";
import { ReviewQuestionCard } from "@/components/review-question";
import { Badge, DataRow, SectionTitle } from "@/components/ui/primitives";
import { aiAvailability } from "@/lib/ai/config";
import { prepareAttempt } from "@/lib/ai/run";
import { loadAiGradingMode } from "@/lib/ai/settings";
import { requireStaff } from "@/lib/auth";
import {
  formatDateTime,
  formatDuration,
  formatPoints,
  lessonPath,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { AttemptReview } from "@/lib/types";

export const dynamic = "force-dynamic";
/** فتح التسليم قد يصحّح المقالي قبل الرسم، ومهلة ١٠ ثواني كانت بتقفل الطلب. */
export const maxDuration = 60;

export default async function GradeAttemptPage({
  params,
}: PageProps<"/admin/grading/[attemptId]">) {
  const { attemptId } = await params;
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const supabase = await createClient();
  const availability = aiAvailability();

  const [reviewRes, studentRes, gradingMode, suggestionsRes] = await Promise.all([
    supabase.rpc("get_attempt_review", { p_attempt_id: attemptId }),
    // تسمية المفتاح إجبارية: exam_attempts مرتبط بـ profiles عبر student_id
    // وعبر voided_by، فترك الاسم مجرداً يجعل PostgREST يرفض الاستعلام.
    supabase
      .from("exam_attempts")
      .select("student_id, profiles!exam_attempts_student_id_fkey(full_name, phone)")
      .eq("id", attemptId)
      .maybeSingle(),
    availability === "ready" ? loadAiGradingMode() : Promise.resolve("unavailable" as const),
    supabase
      .from("ai_grade_suggestions")
      .select("question_id, awarded_points, feedback")
      .eq("attempt_id", attemptId),
  ]);
  const { data, error } = reviewRes;

  if (error || !data) notFound();

  let review = data as AttemptReview;
  const student = studentRes.data;

  const profile = student?.profiles as unknown as {
    full_name: string;
    phone: string;
  } | null;

  const aiMode = availability === "ready" && gradingMode !== "unavailable" ? gradingMode : null;

  const suggestionMap: Record<string, { awarded_points: number; feedback: string }> = {};
  let prepareError: string | null = null;
  if (aiMode) {
    const suggestionRows = suggestionsRes.data;
    for (const row of suggestionRows ?? []) {
      suggestionMap[row.question_id] = {
        awarded_points: Number(row.awarded_points),
        feedback: row.feedback ?? "",
      };
    }

    const pending = review.questions.filter((question) => {
      if (question.type !== "essay" || question.awarded_points !== null) return false;
      const text =
        question.response && "text" in question.response ? question.response.text.trim() : "";
      if (!text && question.image_path) return false;
      if (aiMode === "suggest" && suggestionMap[question.id]) return false;
      return true;
    });

    if (pending.length > 0) {
      const result = await prepareAttempt(attemptId, { force: false, publish: "from-setting" });
      if ("error" in result) {
        prepareError = result.error;
        for (const row of result.saved ?? []) {
          suggestionMap[row.question_id] = {
            awarded_points: row.awarded_points,
            feedback: row.feedback,
          };
        }
      } else {
        for (const row of result.suggestions) {
          suggestionMap[row.question_id] = {
            awarded_points: row.awarded_points,
            feedback: row.feedback,
          };
        }
        if (result.published) {
          const again = await supabase.rpc("get_attempt_review", { p_attempt_id: attemptId });
          if (again.data) review = again.data as AttemptReview;
        }
      }
    }
  }

  const { attempt, exam, questions } = review;
  const essays = questions.filter((q) => q.type === "essay");
  const objective = questions.filter((q) => q.type !== "essay");
  const alreadyGraded = attempt.status === "graded";
  const aiUnreviewed = essays.some((question) => question.grade_source === "ai");

  return (
    <>
      <Link
        href="/admin/grading"
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"
      >
        <ChevronRight className="size-4" strokeWidth={1.5} />
        تصحيح الامتحانات
      </Link>

      <div className="mb-6">
        <p className="text-xs text-ink-3">
          {lessonPath(review.chapter_position, review.lesson_position, review.lesson_kind, review.chapter_kind)} · {exam.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold text-ink sm:text-2xl">
            {profile?.full_name}
          </h1>
          {alreadyGraded ? (
            <Badge tone="ok">تم التصحيح</Badge>
          ) : (
            <Badge tone="wait">بانتظار التصحيح</Badge>
          )}
          {aiUnreviewed ? <Badge tone="wait">ذكاء اصطناعي — بانتظار مراجعتك</Badge> : null}
          {attempt.exceeded_duration ? <Badge tone="muted">تجاوز الوقت</Badge> : null}
        </div>
        {profile?.phone ? (
          <p dir="ltr" className="tnum mt-1 text-right text-xs text-ink-3">
            {profile.phone}
          </p>
        ) : null}
      </div>

      <div className="card mb-8 px-4 py-2 sm:px-5">
        <div className="divide-y-[0.5px] divide-line">
          <DataRow label="درجة الأسئلة الموضوعية">
            {formatPoints(attempt.auto_score)} من{" "}
            {formatPoints(objective.reduce((s, q) => s + Number(q.points), 0))}
          </DataRow>
          <DataRow label="درجة الأسئلة المقالية">
            {attempt.manual_score === null
              ? "لسه ما اتصححتش"
              : `${formatPoints(attempt.manual_score)} من ${formatPoints(
                  essays.reduce((s, q) => s + Number(q.points), 0),
                )}`}
          </DataRow>
          <DataRow label="وقت التسليم">{formatDateTime(attempt.submitted_at)}</DataRow>
          <DataRow label="الوقت المستغرق">
            {formatDuration(attempt.time_spent_seconds)}
            {exam.duration_minutes ? (
              <span className="text-ink-3"> · المدة {exam.duration_minutes} دقيقة</span>
            ) : null}
          </DataRow>
        </div>
      </div>

      {availability === "incomplete" ? (
        <p className="mb-4 text-xs leading-relaxed text-ink-3">
          الذكاء الاصطناعي ناقص عنوان الخدمة أو اسم الموديل. التصحيح هنا يدوي زي الأول.
        </p>
      ) : null}
      {availability === "ready" && gradingMode === "unavailable" ? (
        <p className="mb-4 text-xs leading-relaxed text-ink-3">
          تحديث قاعدة البيانات لسه ما اتطبّقش. شغّل ملف SQL رقم ٣٦ بعد الملفات ٣٢ إلى ٣٥.
          التصحيح هنا يدوي لحد ما تعمله.
        </p>
      ) : null}

      {essays.length > 0 ? (
        <section className="mb-8">
          <SectionTitle>الأسئلة المقالية</SectionTitle>
          <GradingForm
            attemptId={attemptId}
            questions={essays}
            alreadyGraded={alreadyGraded}
            mode={aiMode}
            suggestions={suggestionMap}
            initialError={prepareError}
          />
        </section>
      ) : (
        <p className="card mb-8 px-4 py-6 text-center text-sm text-ink-3">
          الامتحان ده مافيهوش أسئلة مقالية.
        </p>
      )}

      {objective.length > 0 ? (
        <section>
          <SectionTitle>الأسئلة الموضوعية</SectionTitle>
          <p className="mb-3 text-xs leading-relaxed text-ink-3">
            {isAdmin
              ? "اتصححت آلياً. اختيار الطالبة ظاهر جنب الصحيح، وتقدر تعدّل درجة أي سؤال من تحت — مثلاً لو اعتبرت إكمال الفراغات صح."
              : "اتصححت آلياً. اختيار الطالبة ظاهر جنب الصحيح."}
          </p>
          <ol className="flex flex-col gap-4">
            {objective.map((question, index) => (
              <ReviewQuestionCard
                key={question.id}
                question={question}
                index={index}
                attemptId={attemptId}
                viewer="teacher"
              >
                {isAdmin ? (
                  <OverrideScore
                    attemptId={attemptId}
                    questionId={question.id}
                    points={Number(question.points)}
                    awarded={
                      question.awarded_points === null
                        ? null
                        : Number(question.awarded_points)
                    }
                  />
                ) : null}
              </ReviewQuestionCard>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
