"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { prepareAttempt, type PrepareOk } from "@/lib/ai/run";
import type { ChatFailureReason } from "@/lib/ai/chat";
import { createClient } from "@/lib/supabase/server";

export async function prepareAttemptAction(
  attemptId: string,
  force = false,
): Promise<PrepareOk | { error: string; reason?: ChatFailureReason }> {
  await requireAdmin();
  const result = await prepareAttempt(attemptId, { force, publish: "from-setting" });
  if ("ok" in result && result.published) {
    revalidatePath("/admin");
    revalidatePath("/admin/grading");
    revalidatePath(`/admin/grading/${attemptId}`);
    revalidatePath(`/results/${attemptId}`);
  }
  return result;
}

export async function setAiGradingModeAction(
  mode: "auto" | "suggest",
): Promise<{ ok: true } | { error: string }> {
  await requireAdmin();
  if (mode !== "auto" && mode !== "suggest") {
    return { error: "الوضع ده مش معروف." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("platform_settings")
    .update({ ai_grading_mode: mode })
    .eq("id", true);

  if (error) {
    return {
      error: "تعذّر حفظ الإعداد. لو تحديث قاعدة البيانات لسه ما اتطبّقش، شغّل ملف SQL رقم ٣٦ بعد الملفات ٣٢ إلى ٣٥.",
    };
  }

  revalidatePath("/admin/grading");
  return { ok: true };
}
