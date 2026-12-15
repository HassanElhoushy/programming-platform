import { createClient } from "@/lib/supabase/server";

export interface SchoolYear {
  /** YYYY-MM-DD، أو null لو لسه متحددش أو القراءة فشلت. */
  endsOn: string | null;
  error: string | null;
}

export async function readSchoolYear(): Promise<SchoolYear> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("school_year_ends_on")
    .eq("id", true)
    .maybeSingle();

  if (error) return { endsOn: null, error: error.message };
  return { endsOn: data?.school_year_ends_on ?? null, error: null };
}

/**
 * اليوم نفسه لسه جوا الباقة. تاريخ فاضي يعني المدرّس لسه محدّدوش،
 * فالصلاحية الشاملة تفضل مفتوحة زي ما كانت قبل التاريخ.
 * المقارنة بتوقيت القاهرة، زي الدالة في قاعدة البيانات.
 */
export function schoolYearIsOpen(endsOn: string | null, now = new Date()): boolean {
  if (!endsOn) return true;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "numeric",
  }).format(now);
  return endsOn.slice(0, 10) >= today;
}
