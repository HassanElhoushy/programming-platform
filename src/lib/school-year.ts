import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export { schoolYearIsOpen } from "@/lib/school-year-open";

export interface SchoolYear {
  /** YYYY-MM-DD، أو null لو لسه متحددش أو القراءة فشلت. */
  endsOn: string | null;
  error: string | null;
}

export const readSchoolYear = cache(async function readSchoolYear(): Promise<SchoolYear> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("school_year_ends_on")
    .eq("id", true)
    .maybeSingle();

  if (error) return { endsOn: null, error: error.message };
  return { endsOn: data?.school_year_ends_on ?? null, error: null };
});
