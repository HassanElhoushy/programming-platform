import type { SupabaseClient } from "@supabase/supabase-js";

import "server-only";

import type {
  AttemptFilter,
  CountResult,
  ListResult,
  OpsDb,
  ProfileFilter,
  QueryError,
  SchoolYearResult,
} from "@/lib/ops-summary";

/**
 * القراءة بالمفتاح السرّي بعد ما المسار يتأكد من التوكن.
 * العدّ head من غير صفوف. أسماء الجداول متغير عشان قاعدة لسه ما نزلتش
 * عليها الملفات ترجع null بدل ما تفشل الفحص، ولو الجداول موجودة العدّ حقيقي.
 * ممنوع select لنص رسالة أو ملاحظة تصحيح أو اسم أو موبايل.
 */

const PACKAGES = "student_packages";
const STUDY_MESSAGES = "study_messages";
const SCHOOL_YEAR = "school_year_ends_on";

function countOf(result: {
  count: number | null;
  error: QueryError | null;
}): CountResult {
  return { count: result.count, error: result.error };
}

export function createSupabaseOpsDb(admin: SupabaseClient): OpsDb {
  return {
    async countProfiles(filter: ProfileFilter): Promise<CountResult> {
      let query = admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "student");

      if (filter.kind === "track") query = query.eq("track", filter.track);
      else if (filter.kind === "new") query = query.gte("created_at", filter.sinceIso);
      else if (filter.kind === "pending") query = query.eq("status", "pending");
      else if (filter.kind === "blocked") query = query.eq("status", "blocked");
      else if (filter.kind === "full_access_active") {
        query = query.eq("status", "active").eq("full_access", true);
      }

      return countOf(await query);
    },

    async countAttempts(filter: AttemptFilter): Promise<CountResult> {
      /*
       * إعادة الحل تسيب المحاولة القديمة voided وتفتح واحدة جديدة.
       * القديم مش بيتعدّ، عشان الأسبوع ما يتحسبش مرتين. طابور التصحيح
       * هو status = submitted زي صفحة المدرّس.
       */
      let query = admin
        .from("exam_attempts")
        .select("id", { count: "exact", head: true })
        .is("voided_at", null);

      if (filter.kind === "submitted_since") {
        query = query.gte("submitted_at", filter.sinceIso);
      } else {
        query = query.eq("status", "submitted");
      }

      return countOf(await query);
    },

    async readSchoolYear(): Promise<SchoolYearResult> {
      const { data, error } = await admin
        .from("platform_settings")
        .select(SCHOOL_YEAR)
        .eq("id", true)
        .maybeSingle();
      return { data, error };
    },

    async countPackagesGrantedSince(sinceIso: string): Promise<CountResult> {
      return countOf(
        await admin
          .from(PACKAGES)
          .select("student_id", { count: "exact", head: true })
          .gte("granted_at", sinceIso),
      );
    },

    async countPackagesExpiring(nowIso: string, untilIso: string): Promise<CountResult> {
      return countOf(
        await admin
          .from(PACKAGES)
          .select("student_id", { count: "exact", head: true })
          .not("expires_at", "is", null)
          .is("revoked_at", null)
          .gte("expires_at", nowIso)
          .lte("expires_at", untilIso),
      );
    },

    async countStudyMessagesSince(sinceIso: string): Promise<CountResult> {
      return countOf(
        await admin
          .from(STUDY_MESSAGES)
          .select("id", { count: "exact", head: true })
          .gte("created_at", sinceIso),
      );
    },

    async listUserStudyMessages(
      sinceIso: string,
      page: number,
      pageSize: number,
    ): Promise<ListResult> {
      const from = page * pageSize;
      const { data, error } = await admin
        .from(STUDY_MESSAGES)
        .select("student_id, created_at")
        .eq("speaker", "user")
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: true })
        .order("student_id", { ascending: true })
        .range(from, from + pageSize - 1);
      return { rows: (data ?? []) as Record<string, unknown>[], error };
    },

    async listAiUnreviewed(page: number, pageSize: number): Promise<ListResult> {
      /*
       * قائمة «بانتظار مراجعتك» هي grade_source = ai على محاولة مش
       * متبطلة. جدول ai_grade_suggestions بيتساب بعد النشر، فعدّه
       * هيكرر الدرجة المنشورة. الاقتراح اللي لسه ما اتنشرش أصلاً
       * جوه طابور submitted. بنعدّ المحاولات مش الإجابات، ومن غير
       * نص الملاحظة.
       */
      const from = page * pageSize;
      const { data, error } = await admin
        .from("answers")
        .select("attempt_id, exam_attempts!inner(voided_at)")
        .eq("grade_source", "ai")
        .is("exam_attempts.voided_at", null)
        .order("attempt_id", { ascending: true })
        .range(from, from + pageSize - 1);
      return { rows: (data ?? []) as Record<string, unknown>[], error };
    },
  };
}
