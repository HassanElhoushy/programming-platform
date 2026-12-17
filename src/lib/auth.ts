import { cache } from "react";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string | null;
  profile: Profile;
}

/**
 * المستخدم الحالي مع ملفه. مغلّفة بـ cache() فلا تتكرر الاستعلامات
 * عندما ينادي أكثر من مكوّن في نفس الطلب.
 *
 * نستخدم getUser() لا getSession(): الأولى تتحقق من التوكن مع خادم Auth،
 * والثانية تكتفي بما في الكوكي وهو مصدر غير موثوق للتفويض.
 */
export const getAuthUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const user = await getAuthUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return { id: user.id, email: user.email ?? null, profile: profile as Profile };
});

/**
 * وقت كلمة السر مش وقت فتح المنصة: الجلسة تفضل شهور والـ last_sign_in_at
 * ما بيتحركش. نكتب last_seen_at هنا، وعلى الأكثر مرة كل دقيقتين.
 */
const SEEN_GAP_MS = 2 * 60 * 1000;

export async function recordPresence(profile: Profile) {
  const last = profile.last_seen_at ? Date.parse(profile.last_seen_at) : 0;
  if (Number.isFinite(last) && Date.now() - last < SEEN_GAP_MS) return;

  const supabase = await createClient();
  await supabase.rpc("touch_last_seen");
}

/**
 * جلسة قائمة بلا ملف مستخدم.
 *
 * تحدث إذا أُنشئ الحساب قبل وجود جدول profiles، أو حُذف الصف يدوياً. لولا
 * التعامل معها لدارت الصفحة الرئيسية وصفحة الدخول على بعضهما بلا نهاية:
 * الأولى ترى أن لا ملف فتحوّل إلى الدخول، والـ proxy يرى جلسة قائمة فيعيده.
 * نوجّهها إلى /pending لأنها ليست مساراً عاماً، فتتوقف الحلقة.
 */
export async function hasOrphanSession(): Promise<boolean> {
  const user = await getAuthUser();
  if (!user) return false;
  return (await getSessionUser()) === null;
}

/** يضمن أن المستخدم طالب مفعّل، وإلا حوّله للمكان المناسب. */
export const requireStudent = cache(async function requireStudent(): Promise<SessionUser> {
  const session = await getSessionUser();

  if (!session) redirect((await hasOrphanSession()) ? "/pending" : "/login");
  if (session.profile.role === "admin") redirect("/admin");
  if (session.profile.role === "assistant") redirect("/admin/students");
  // الموقوف يرجع لصفحة الانتظار. اللي لسه pending يدخل المنصة
  // عشان يجرب الدرس الأول، وباقي المنهج يتقفل من قاعدة البيانات.
  if (session.profile.status === "blocked") redirect("/pending");
  if (session.profile.status !== "active" && session.profile.status !== "pending") {
    redirect("/pending");
  }

  await recordPresence(session.profile);
  return session;
});

/**
 * مدرّس أو مساعد شغّال. المساعد يصل للطلبة وللتصحيح.
 * باقي لوحة المدرّس ترفضه في requireAdmin.
 */
export const requireStaff = cache(async function requireStaff(): Promise<SessionUser> {
  const session = await getSessionUser();

  if (!session) redirect((await hasOrphanSession()) ? "/pending" : "/login");

  const role = session.profile.role;
  const staff = role === "admin" || role === "assistant";
  if (!staff || session.profile.status !== "active") redirect("/");

  if (role === "assistant") await recordPresence(session.profile);
  return session;
});

/** يضمن أن المستخدم هو المدرّس. المساعد يروح لقائمة الطلبة. */
export const requireAdmin = cache(async function requireAdmin(): Promise<SessionUser> {
  const session = await requireStaff();
  if (session.profile.role !== "admin") redirect("/admin/students");
  return session;
});
