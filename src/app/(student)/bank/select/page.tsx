import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { LessonPicker, type PickerChapter } from "./lesson-picker";
import { visiblePickerChapters } from "./review-solved";
import { SubscribePanel } from "@/components/subscribe-panel";
import { PageHeader, QueryError } from "@/components/ui/primitives";
import { requireStudent } from "@/lib/auth";
import { studentPageMetadata } from "@/lib/brand";
import {
  bankChapterHint,
  bankChapterName,
  bankLessonTitle,
  lessonName,
  reviewScope,
  type UiLocale,
} from "@/lib/format";
import {
  resolveBankSummary,
  tallyQuestionProgress,
} from "@/lib/bank-summary";
import { fetchAllPages } from "@/lib/postgrest-pages";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: PageProps<"/bank/select">) {
  const params = await searchParams;
  const session = await requireStudent();
  const en = session.profile.track === "en";
  const review = params.mode === "review";
  return studentPageMetadata(
    review ? "راجع اللي اتحل · بنك الأسئلة" : "اختار دروسك · بنك الأسئلة",
    review ? "Review what you solved · Question bank" : "Choose your lessons · Question bank",
    en,
  );
}

interface BankRow {
  id: string;
  lesson_id: string;
  lessons: {
    id: string;
    position: number;
    title: string;
    kind: string;
    chapters: { id: string; position: number; title: string; kind: string } | null;
  } | null;
}

/**
 * اختيار نطاق التدريب.
 *
 * الصفحة ترسم الشجرة الموجودة في قاعدة البيانات: كل درس صفٌّ له تشيك
 * بوكس، وتشييك الفصل يشيّك دروسه. ولذلك لا حالة خاصة لمراجعة ختام الفصل
 * — هي درس نوعه review فتظهر صفاً مثل غيرها — ولا لمراجعة الترم: هي درس
 * في حاوية مراجعات، فتظهر مجموعةً أختاً للفصول لا داخلها.
 *
 * الاستثناء وضع «راجع اللي اتحل»: الدرس الذي لم يُحل فيه سؤال يتشال،
 * والفصل الذي لا يبقى فيه درس يتشال معه. تشييك الفصل بعد كده يشيّك
 * الدروس المتحلّة بس. «اختار دروسك» يفضل على الشجرة كاملة.
 *
 * والأمر الثاني هو الذي يجعل هذه الصفحة ضرورية: من شيّك الفصول الأربعة
 * الأولى لا تصله أسئلة ختام الترم أبداً، لأنها ليست ابنة أي فصل منها.
 */
export default async function BankSelectPage({
  searchParams,
}: PageProps<"/bank/select">) {
  const params = await searchParams;
  const review = params.mode === "review";
  const sessionUser = await requireStudent();
  if (sessionUser.profile.status === "pending") {
    return (
      <SubscribePanel
        mode="trial"
        fullName={sessionUser.profile.full_name}
        phone={sessionUser.profile.phone}
        track={sessionUser.profile.track}
        email={sessionUser.email}
      />
    );
  }
  const locale: UiLocale = sessionUser.profile.track === "en" ? "en" : "ar";
  const en = locale === "en";

  const supabase = await createClient();

  const [banksRes, summaryRes] = await Promise.all([
    supabase
      .from("exams")
      .select(
        "id, lesson_id, lessons(id, position, title, kind, chapters(id, position, title, kind))",
      )
      .eq("kind", "bank")
      .eq("is_open", true)
      .is("archived_at", null),
    supabase.rpc("get_bank_summary"),
  ]);

  if (banksRes.error) return <QueryError message={banksRes.error.message} locale={locale} />;

  const banks = (banksRes.data ?? []) as unknown as BankRow[];
  const bankIds = banks.map((b) => b.id);

  if (bankIds.length === 0) {
    return (
      <>
        <BackLink locale={locale} />
        <p className="card px-4 py-8 text-center text-sm text-ink-3">
          {en ? "No question banks are open for you right now." : "مفيش بنوك متاحة لك دلوقتي."}
        </p>
      </>
    );
  }

  const summary = await resolveBankSummary({
    data: summaryRes.data,
    error: summaryRes.error,
    legacy: async () => {
      const [questionsRes, progressRes] = await Promise.all([
        fetchAllPages<{ id: string; exam_id: string }>((from, to) =>
          supabase
            .from("questions")
            .select("id, exam_id")
            .in("exam_id", bankIds)
            .order("id", { ascending: true })
            .range(from, to),
        ),
        fetchAllPages<{ question_id: string; state: string; forgot: boolean | null }>((from, to) =>
          supabase
            .from("bank_progress")
            .select("question_id, state, forgot")
            .order("question_id", { ascending: true })
            .range(from, to),
        ),
      ]);
      if (questionsRes.error) return { counts: [], error: questionsRes.error };
      if (progressRes.error) return { counts: [], error: progressRes.error };
      return {
        counts: tallyQuestionProgress(
          (questionsRes.data ?? []).map((question) => ({
            id: question.id,
            examId: question.exam_id,
          })),
          (progressRes.data ?? []).map((row) => ({
            questionId: row.question_id,
            state: row.state,
            forgot: !!row.forgot,
          })),
        ),
        error: null,
      };
    },
  });

  if (summary.error || !summary.counts) {
    return (
      <QueryError
        message={summary.error?.message ?? (en ? "Could not load the question bank." : "تعذّر تحميل بنك الأسئلة.")}
        locale={locale}
      />
    );
  }

  const statsOf = new Map(
    summary.counts.map((row) => [
      row.examId,
      { total: row.total, mastered: row.mastered, todo: row.todo, forgot: row.forgot },
    ]),
  );

  /* الشجرة: فصل ← دروسه التي لها بنك */
  const byChapter = new Map<string, PickerChapter>();

  for (const bank of banks) {
    const lesson = bank.lessons;
    const chapter = lesson?.chapters;
    if (!lesson || !chapter) continue;

    const entry =
      byChapter.get(chapter.id) ??
      ({
        id: chapter.id,
        label: bankChapterName(chapter.position, chapter.kind, locale),
        hint: bankChapterHint(chapter.kind, locale),
        position: chapter.kind === "review" ? Number.MAX_SAFE_INTEGER : chapter.position,
        lessons: [],
      } satisfies PickerChapter);

    const stats = statsOf.get(bank.id) ?? {
      total: 0,
      mastered: 0,
      todo: 0,
      forgot: 0,
    };

    entry.lessons.push({
      id: lesson.id,
      title: chapter.kind === "review" ? bankLessonTitle(lesson.title, locale) : lesson.title,
      /*
       * داخل الأسئلة الشاملة لا يُكتب "مراجعة الفصل" فوق كل صف: العنوان
       * يقول ما تغطّيه («الترم الأول»)، والكلمة تكرار.
       */
      label:
        chapter.kind === "review"
          ? en
            ? "Questions"
            : "أسئلة"
          : lesson.kind === "review"
            ? en
              ? "Chapter questions"
              : "أسئلة الفصل"
            : lessonName(lesson.position, lesson.kind, locale),
      blurb: chapter.kind === "review" ? reviewScope(lesson.position, locale) : null,
      position: lesson.position,
      ...stats,
    });

    byChapter.set(chapter.id, entry);
  }

  // حاوية المراجعات أخت الفصول لا واحدة منها، ومكانها الطبيعي بعدها كلها
  const chapters = [...byChapter.values()]
    .sort((a, b) => a.position - b.position)
    .map((chapter) => ({
      ...chapter,
      lessons: [...chapter.lessons].sort((a, b) => a.position - b.position),
    }));

  const visible = visiblePickerChapters(chapters, review);

  return (
    <>
      <BackLink locale={locale} />
      <PageHeader
        title={review ? (en ? "Review what you solved" : "راجع اللي اتحل") : en ? "Choose your lessons" : "اختار دروسك"}
        subtitle={
          review
            ? en
              ? "Pick the lesson or chapter you want to check you still remember"
              : "حدّد الدرس أو الفصل اللي عايز تتأكد إنك لسه فاكره"
            : en
              ? "Pick what you have not solved yet — a lesson, a chapter, or a mix of your own"
              : "حدّد اللي لسه ما اتحلّش — درس، فصل، أو خلطة من عندك"
        }
      />
      {review && visible.length === 0 ? (
        <p className="card px-4 py-8 text-center text-sm leading-relaxed text-ink-3">
          {en
            ? "You have not solved any bank questions yet. Solve the questions first, then come back here to review what you still remember."
            : "لسه ما حلّيتش أي سؤال في البنك. حلّ الأسئلة الأول، وبعدين ارجع هنا تراجع اللي لسه فاكره."}
        </p>
      ) : (
        <LessonPicker chapters={visible} review={review} locale={locale} />
      )}
    </>
  );
}

function BackLink({ locale = "ar" }: { locale?: UiLocale }) {
  return (
    <Link
      href="/bank"
      className="mb-4 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"
    >
      <ChevronRight className="size-4 ltr:rotate-180" strokeWidth={1.5} />
      {locale === "en" ? "Question bank" : "بنك الأسئلة"}
    </Link>
  );
}
