"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/actions/admin-content";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const GENERIC = "حصلت مشكلة أثناء الحفظ. حاول تاني.";

/** حد الإعادة واحد للمنصة كلها. صفر يعني محاولة واحدة من غير إعادة. */
export async function setMaxExtraAttemptsAction(value: number): Promise<ActionResult> {
  await requireAdmin();

  if (!Number.isInteger(value) || value < 0 || value > 30) {
    return { error: "اكتب رقم صحيح من 0 لـ 30." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("platform_settings")
    .update({ max_extra_attempts: value })
    .eq("id", true);

  if (error) {
    if (error.message.includes("max_extra_attempts")) {
      return {
        error: "الإعادة لسه مش متظبطة على قاعدة البيانات. شغّل ملف 37_self_retakes.sql الأول.",
      };
    }
    return { error: GENERIC };
  }

  revalidatePath("/admin");
  revalidatePath("/results", "layout");
  revalidatePath("/exams", "layout");
  return { ok: true };
}
