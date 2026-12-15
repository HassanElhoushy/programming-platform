import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { QUESTION_STEM_COLUMNS, protectedExamIds, type Stem } from "@/lib/study/guard";

/**
 * نصوص الأسئلة اللي لسه الطالب ممكن يمتحن فيها، عشان نكتشف اللصق.
 * لو الاستعلام وقع، نرجّع قائمة فاضية: التعليمات لسه بتمنع الإجابة،
 * والمفتاح عمره ما اتطلب.
 */
export async function loadProtectedStems(supabase: SupabaseClient): Promise<Stem[]> {
  const [examsRes, attemptsRes] = await Promise.all([
    supabase.from("exams").select("id, kind, reveal_answers").is("archived_at", null),
    supabase.from("exam_attempts").select("exam_id, status").is("voided_at", null),
  ]);

  if (examsRes.error || attemptsRes.error) {
    console.error(
      "study stems",
      examsRes.error?.code ?? attemptsRes.error?.code ?? "query",
    );
    return [];
  }

  const ids = [...protectedExamIds(examsRes.data ?? [], attemptsRes.data ?? [])];
  if (ids.length === 0) return [];

  const stems: Stem[] = [];
  try {
    for (let offset = 0; offset < ids.length; offset += 30) {
      const slice = ids.slice(offset, offset + 30);
      let from = 0;
      for (;;) {
        const { data, error } = await supabase
          .from("questions")
          .select(QUESTION_STEM_COLUMNS)
          .in("exam_id", slice)
          .range(from, from + 999);
        if (error) throw error;
        const rows = data ?? [];
        for (const row of rows) {
          if (typeof row.body === "string" && row.body.trim()) {
            stems.push({ id: row.id, body: row.body });
          }
        }
        if (rows.length < 1000) break;
        from += 1000;
      }
    }
  } catch (error) {
    console.error("study stems page", error instanceof Error ? error.name : "query");
    return [];
  }

  return stems;
}
