/**
 * PostgREST يقصّ الرد عند ١٠٠٠ صف ولا يضع شيئاً في error.
 * العدّ من الصفوف الراجعة يكتب «٠ سؤال» والبنك مليان — القصّ نجاح ناقص
 * لا فشل، فـ `data ?? []` يبتلعه.
 *
 * العدّ لكل امتحان يبقى `questions(count)` جوه استعلام الامتحان: العدّ
 * في القاعدة مش صفوف راجعة، فالقصّ لا يمسّه.
 *
 * لما القائمة نفسها لازمة (معرّفات عشان تقدّم الطالب، أو أسئلة الجلسة)،
 * اطلب صفحة جديدة في كل نداء ورتّبها بعمود فريد. من غير الترتيب الـ
 * offset يتخطى صفوفاً بين الطلبات. الحلقة تقف لما الصفحة ترجع أقل من
 * حجمها. لو الخطأ حصل في صفحة لاحقة نرجّع فشل من غير الصفوف الناقصة،
 * عشان الواجهة ما تعرضش عدداً أنقص من الحقيقة.
 */

export const POSTGREST_PAGE_SIZE = 1000;

/** سقف أمان لو الخادم تجاهل range وفضّل يرجّع صفحة كاملة للأبد. */
const DEFAULT_MAX_ROWS = 100_000;

export interface PageChunk<T> {
  data: T[] | null;
  error: { message: string } | null;
}

export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageChunk<T>>,
  options?: { pageSize?: number; maxRows?: number },
): Promise<{ data: T[]; error: { message: string } | null }> {
  const pageSize = options?.pageSize ?? POSTGREST_PAGE_SIZE;
  const maxRows = options?.maxRows ?? DEFAULT_MAX_ROWS;
  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    !Number.isInteger(maxRows) ||
    maxRows < 1
  ) {
    return { data: [], error: { message: "تعذّر قراءة الصفوف" } };
  }

  const data: T[] = [];
  let from = 0;

  for (;;) {
    const { data: page, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: [], error };

    const rows = page ?? [];
    data.push(...rows);
    if (data.length > maxRows) {
      return { data: [], error: { message: "تعذّر قراءة كل الصفوف" } };
    }
    if (rows.length < pageSize) return { data, error: null };
    from += pageSize;
  }
}

/**
 * شكل `questions(count)` مصفوفة من صف واحد: `[{ count }]`.
 * بعض الردود ترجع الرقم نفسه أو كائناً واحداً، والاتنين عدّ صحيح.
 * أي شكل تاني يُحسب صفراً عشان الصفحة ما تكمّلش على قيمة بايظة.
 */
export function embeddedCount(
  embedded: { count?: number | null }[] | { count?: number | null } | number | null | undefined,
): number {
  if (typeof embedded === "number") return finiteCount(embedded);
  const row = Array.isArray(embedded) ? embedded[0] : embedded;
  return finiteCount(row?.count);
}

function finiteCount(count: number | null | undefined): number {
  return typeof count === "number" && Number.isFinite(count) && count >= 0 ? count : 0;
}
