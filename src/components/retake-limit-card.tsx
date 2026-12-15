import { RetakeLimitForm } from "@/components/retake-limit-form";
import { createClient } from "@/lib/supabase/server";

/** إعداد واحد للمنصة. لو العمود لسه مش موجود، الكارت يقول شغّل ملف الترحيل. */
export async function RetakeLimitCard() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("max_extra_attempts")
    .eq("id", true)
    .maybeSingle();

  const raw = data?.max_extra_attempts;
  const initial = typeof raw === "number" ? raw : 2;

  return <RetakeLimitForm initial={initial} missing={Boolean(error)} />;
}
