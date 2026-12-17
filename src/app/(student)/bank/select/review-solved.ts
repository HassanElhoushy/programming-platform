/**
 * شجرة «راجع اللي اتحل».
 *
 * المراجعة ما فيهاش غير اللي اتحل فعلاً: `mastered` هو عدد الأسئلة اللي
 * حالتها `correct`. درس بـ `mastered = 0` — ما اتشافش أو اتغلط فيه — ما
 * يتراجَعش، فيتشال. والفصل اللي ما فضل فيه درس بعد القص يتشال هو كمان،
 * عشان ما تظهرش مجموعة فاضية وتشيكها يشيّك ولا حاجة.
 *
 * «اختار دروسك» يرجّع الشجرة نفسها من غير قص: الغلط واللي ما اتشافش لسه
 * شغل جديد، مش مراجعة.
 */

export interface SolvedLesson {
  mastered: number;
}

export interface SolvedChapter<L extends SolvedLesson = SolvedLesson> {
  lessons: readonly L[];
}

export function visiblePickerChapters<
  L extends SolvedLesson,
  C extends SolvedChapter<L>,
>(chapters: readonly C[], review: boolean): C[] {
  if (!review) return chapters as C[];

  const visible: C[] = [];
  for (const chapter of chapters) {
    const lessons = chapter.lessons.filter((lesson) => lesson.mastered > 0);
    if (lessons.length === 0) continue;
    // القص يستبدل قائمة الدروس فقط. باقي حقول الفصل (الاسم والترتيب) تفضل.
    visible.push({ ...chapter, lessons } as C);
  }
  return visible;
}

/** عدد الأسئلة اللي تتراجع لو الطالب شيّك الفصل كله بعد القص. */
export function chapterSolvedCount(chapter: SolvedChapter): number {
  return chapter.lessons.reduce((sum, lesson) => sum + lesson.mastered, 0);
}
