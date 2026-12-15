"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/actions/admin-content";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const GENERIC = "حصلت مشكلة أثناء الحفظ. حاول تاني.";

/**
 * آخر يوم تفضل فيه الباقة الأساسية شغالة. تاريخ واحد لكل الطلبة،
 * مش منسوخ على كل حساب. فاضي يرجّع الصلاحية مفتوحة لحد ما يتحدد.
 */
export async function setSchoolYearEndAction(value: string): Promise<ActionResult> {
  await requireAdmin();

  const trimmed = value.trim();
  let endsOn: string | null = null;

  if (trimmed) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return { error: "اكتب التاريخ من التقويم." };
    }
    const [year, month, day] = trimmed.split("-").map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      return { error: "التاريخ ده مش موجود." };
    }
    endsOn = trimmed;
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("platform_settings")
    .update({ school_year_ends_on: endsOn })
    .eq("id", true);

  if (error) {
    if (error.message.includes("school_year_ends_on")) {
      return { error: "تاريخ السنة لسه مش متظبط على قاعدة البيانات. شغّل ملف الترحيل الأول." };
    }
    return { error: GENERIC };
  }

  revalidatePath("/admin/students");
  revalidatePath("/admin/students", "layout");
  revalidatePath("/content");
  revalidatePath("/dashboard");
  return { ok: true };
}

/** يفتح الخلفية المتحركة أو يقفلها عند المدرّس والطلبة مع بعض. */
export async function setMotionBackgroundAction(enabled: boolean): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("platform_settings")
    .update({ motion_background: enabled })
    .eq("id", true);

  if (error) return { error: GENERIC };

  revalidatePath("/", "layout");
  return { ok: true };
}
