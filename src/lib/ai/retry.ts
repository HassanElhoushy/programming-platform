/**
 * «اقترح تاني» يعيد كل الأسئلة لما الاقتراحات مكتملة.
 * لو محاولة سابقة وقفت في النص، الزرار يكمّل الناقص وما يمسحش المحفوظ.
 * صورة من غير نص ما ليهاش اقتراح أصلًا، والدرجة المكتوبة قبل كده ما تتكتبش فوقها.
 */
export function gradingRetryForcesAll(
  questions: { alreadyGraded: boolean; imageOnly: boolean; hasSuggestion: boolean }[],
): boolean {
  const pending = questions.filter((question) => !question.alreadyGraded && !question.imageOnly);
  if (pending.length === 0) return true;
  return pending.every((question) => question.hasSuggestion);
}
