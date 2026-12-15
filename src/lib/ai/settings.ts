import "server-only";

import { createClient } from "@/lib/supabase/server";

/** وضع التصحيح كما حفظه المدرّس. auto هو الافتراضي. */
export async function loadAiGradingMode(): Promise<"auto" | "suggest" | "unavailable"> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("ai_grading_mode")
    .eq("id", true)
    .maybeSingle();

  if (error) return "unavailable";
  return data?.ai_grading_mode === "suggest" ? "suggest" : "auto";
}
