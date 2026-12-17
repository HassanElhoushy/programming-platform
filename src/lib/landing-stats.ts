import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * شريط أرقام صفحة الزائر لمسار واحد. العربي واللغات مرآتان، والزائر
 * لسه ما اختارش، فالأرقام لمسار `ar` فقط.
 *
 * اتراجعت على القاعدة:
 *   ٧  = فصول kind=chapter غير المؤرشفة. حاوية المراجعة مش فصل.
 *   ٢٣ = دروس kind=lesson غير المؤرشفة جوه الفصول دي. دروس الختام
 *        kind=review مش في العدد — كل الدروس ٣٦.
 *   ٥٩ = تدريب وامتحان (kind practice أو exam) غير مؤرشفين، بما فيها
 *        امتحانات الختام. البنك مش في الرقم ده.
 *   الأسئلة = كل أسئلة الامتحانات غير المؤرشفة في المسار، تدريب وامتحان
 *        وبنك. ١٩٠٥ كانت آخر رقم مكتوب قبل العدّ الحي، وتفضل احتياطي
 *        لو القراءة فشلت مش الرقم المعروض والقاعدة شغّالة.
 */

export const LANDING_TRACK = "ar";

export const LANDING_STATS_FALLBACK = {
  chapters: 7,
  lessons: 23,
  practicesAndExams: 59,
  questions: 1905,
} as const;

export interface LandingFact {
  value: string;
  label: string;
}

export interface HeadCount {
  count: number | null;
  error: { message: string } | null;
}

export interface LandingStatsSource {
  countChapters(): PromiseLike<HeadCount>;
  countLessons(): PromiseLike<HeadCount>;
  countPracticesAndExams(): PromiseLike<HeadCount>;
  countQuestions(): PromiseLike<HeadCount>;
}

const LABELS = ["فصول", "درس", "تدريب وامتحان", "سؤال"] as const;

export function landingFacts(
  counts: {
    chapters: number | null;
    lessons: number | null;
    practicesAndExams: number | null;
    questions: number | null;
  } | null,
): LandingFact[] {
  const source = counts ?? {
    chapters: null,
    lessons: null,
    practicesAndExams: null,
    questions: null,
  };
  const values = [
    pick(source.chapters, LANDING_STATS_FALLBACK.chapters),
    pick(source.lessons, LANDING_STATS_FALLBACK.lessons),
    pick(source.practicesAndExams, LANDING_STATS_FALLBACK.practicesAndExams),
    pick(source.questions, LANDING_STATS_FALLBACK.questions),
  ];
  return values.map((value, index) => ({ value: String(value), label: LABELS[index] }));
}

function pick(count: number | null, fallback: number): number {
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return fallback;
  return Math.trunc(count);
}

/** الأربعة وقعوا. صفر من غير خطأ عدّ صحيح ومش فشل. */
export function allLandingCountsFailed(counts: readonly HeadCount[]): boolean {
  return counts.length > 0 && counts.every((count) => count.error !== null);
}

/**
 * فشل استعلام واحد يرجّع احتياطي خانته بس. صفر عدّ صحيح (جدول فاضي)
 * مش فشل. رمي الاستثناء — مفتاح ناقص أو شبكة — يرجّع الشريط كله من الاحتياطي.
 */
export async function loadLandingFacts(source: LandingStatsSource): Promise<LandingFact[]> {
  try {
    const [chapters, lessons, practicesAndExams, questions] = await Promise.all([
      source.countChapters(),
      source.countLessons(),
      source.countPracticesAndExams(),
      source.countQuestions(),
    ]);
    return landingFacts({
      chapters: chapters.error ? null : chapters.count,
      lessons: lessons.error ? null : lessons.count,
      practicesAndExams: practicesAndExams.error ? null : practicesAndExams.count,
      questions: questions.error ? null : questions.count,
    });
  } catch {
    return landingFacts(null);
  }
}

/**
 * العدّ head من غير صفوف. الزائر مش داخل، وسياسة questions مقفولة على
 * authenticated، فالمفتاح السرّي هو اللي يقدر يقرأ العدد من غير ما يفتح
 * نص سؤال. الفلاتر المضمّنة !inner عشان الأرشيف والمسار يقصّوا الصفوف
 * نفسها مش الصفوف المضمّنة بس.
 */
export function landingStatsClient(admin: SupabaseClient): LandingStatsSource {
  const track = LANDING_TRACK;
  return {
    countChapters: () =>
      admin
        .from("chapters")
        .select("id", { count: "exact", head: true })
        .eq("track", track)
        .eq("kind", "chapter")
        .is("archived_at", null),

    countLessons: () =>
      admin
        .from("lessons")
        .select("id, chapters!inner(track, kind, archived_at)", { count: "exact", head: true })
        .eq("kind", "lesson")
        .is("archived_at", null)
        .eq("chapters.track", track)
        .eq("chapters.kind", "chapter")
        .is("chapters.archived_at", null),

    countPracticesAndExams: () =>
      admin
        .from("exams")
        .select("id, lessons!inner(archived_at, chapters!inner(track, archived_at))", {
          count: "exact",
          head: true,
        })
        .in("kind", ["practice", "exam"])
        .is("archived_at", null)
        .is("lessons.archived_at", null)
        .eq("lessons.chapters.track", track)
        .is("lessons.chapters.archived_at", null),

    countQuestions: () =>
      admin
        .from("questions")
        .select(
          "id, exams!inner(archived_at, lessons!inner(archived_at, chapters!inner(track, archived_at)))",
          { count: "exact", head: true },
        )
        .is("exams.archived_at", null)
        .is("exams.lessons.archived_at", null)
        .eq("exams.lessons.chapters.track", track)
        .is("exams.lessons.chapters.archived_at", null),
  };
}
