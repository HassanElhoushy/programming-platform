/**
 * التصحيح التلقائي دفعة واحدة من المتصفح: كل تسليم نداء سيرفر لوحده،
 * عشان مهلة Vercel ما تجمعش سبع إجابات في دالة واحدة.
 * الفاصل عشان الباقة المجانية لجيميناي (حوالي ١٠ طلبات في الدقيقة)
 * ما ترفضش الدفعة كلها مرة واحدة.
 */
export const GRADE_BATCH_GAP_MS = 6_000;
export const GRADE_BATCH_RATE_LIMIT_PAUSE_MS = 15_000;

export function pauseBeforeNextGrade(elapsedMs: number, previousRateLimited: boolean): number {
  const gap = Math.max(0, GRADE_BATCH_GAP_MS - Math.max(0, elapsedMs));
  if (!previousRateLimited) return gap;
  return Math.max(gap, GRADE_BATCH_RATE_LIMIT_PAUSE_MS);
}
