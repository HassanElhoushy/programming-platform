"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation";

export interface FormState {
  error?: string;
  message?: string;
}

/**
 * رسالة واحدة سواء الإيميل مسجّل أو لأ. Supabase أصلاً ما بيقولش،
 * وبعض أخطاؤه (الإيميل مش مسموح له عند المرسِل المدمج، أو حد الإرسال)
 * بتحصل للحساب الموجود بس — لو عرضناها نبقى كشفنا مين عنده حساب.
 */
const RESET_SENT =
  "لو الإيميل ده مسجّل عندنا، هتوصلك رسالة فيها لينك تغيير كلمة السر. بص في الوارد وفي السبام. لو مفيش حاجة وصلت خلال دقايق، اطلب اللينك تاني أو كلّم المدرّس.";

const LINK_DEAD =
  "الرابط خلّص أو اتستخدم قبل كده. اطلب لينك جديد من صفحة نسيت كلمة السر.";

/**
 * التسجيل يتم على السيرفر بالمفتاح السرّي لسببين:
 * أولاً حتى ننشئ الحساب بـ email_confirm فلا ينتظر الطالب رسالة بريد
 * لن يفتحها، وثانياً حتى نعطي رسائل خطأ عربية واضحة بدل أخطاء Supabase.
 *
 * الحساب يُنشأ دائماً بدور طالب وحالة "بانتظار الموافقة" — هذا مفروض في
 * قاعدة البيانات نفسها (trigger + قيود الجدول) ولا يمكن تجاوزه من هنا.
 */
export async function signUpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    full_name: formData.get("full_name"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    password: formData.get("password"),
    track: formData.get("track"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "تحقق من البيانات المدخلة" };
  }

  const { full_name, phone, email, password, track } = parsed.data;
  const admin = createAdminClient();

  const { data: existingPhone } = await admin
    .from("profiles")
    .select("id")
    .eq("phone", phone)
    .maybeSingle();

  if (existingPhone) {
    return { error: "رقم الموبايل ده مسجّل بحساب تاني. لو الحساب بتاعك كلّم المدرّس." };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, phone },
  });

  if (createError) {
    const message = createError.message.toLowerCase();
    if (message.includes("already") || message.includes("registered")) {
      return { error: "البريد الإلكتروني ده مسجّل قبل كده. جرّب تسجّل الدخول." };
    }
    if (message.includes("database error")) {
      return { error: "رقم الموبايل أو البريد مستخدم بالفعل." };
    }
    return { error: "حصلت مشكلة أثناء إنشاء الحساب. حاول تاني." };
  }

  /*
   * المسار لا يُؤخذ من user_metadata: الطالب يقدر يعدّل البيانات دي بعد
   * التسجيل. الاختيار يصل من النموذج، ويُكتب هنا بمفتاح الخدمة على ملفه
   * بعد ما الـ trigger ينشئ الصف بحالة «بانتظار الموافقة».
   */
  const { data: profile, error: trackError } = await admin
    .from("profiles")
    .update({ track })
    .eq("id", created.user.id)
    .select("id")
    .maybeSingle();

  if (trackError || !profile) {
    return {
      error: "اتعمل الحساب، بس المسار ما اتسجلش. كلّم المدرّس قبل ما يوافق على الطلب.",
    };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    return { error: "اتعمل الحساب بنجاح، بس حصلت مشكلة في تسجيل الدخول. جرّب من صفحة الدخول." };
  }

  redirect("/pending");
}

export async function signInAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "تحقق من البيانات المدخلة" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة." };
  }

  redirect("/");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "تحقق من البيانات المدخلة" };
  }

  const origin = await requestOrigin();
  if (!origin) {
    return { error: "حصلت مشكلة. حاول تاني من نفس الصفحة." };
  }

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback`,
  });

  return { message: RESET_SENT };
}

/**
 * كلمة السر الجديدة تتكتب على جلسة الاسترجاع نفسها. حالة الحساب
 * وصلاحياته ما تتلمسش، والتوجيه بعد الحفظ هو توجيه الدخول العادي.
 */
export async function updatePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "تحقق من البيانات المدخلة" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: LINK_DEAD };

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) return { error: passwordUpdateError(error.code) };

  redirect("/");
}

function passwordUpdateError(code: string | undefined) {
  if (code === "same_password") {
    return "كلمة السر دي هي القديمة. اختار واحدة جديدة.";
  }
  if (code === "weak_password") {
    return "كلمة السر دي ضعيفة أو مكشوفة. اختار غيرها، وتكون 8 حروف أو أرقام على الأقل.";
  }
  if (code === "session_not_found" || code === "session_expired" || code === "bad_jwt") {
    return LINK_DEAD;
  }
  return "مقدرناش نغيّر كلمة السر دلوقتي. اطلب لينك جديد وجرب تاني.";
}

/** أصل الطلب عشان redirectTo يرجّع الطالب لنفس المكان اللي طلب منه، محلي أو منشور. */
async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host")?.trim();
  if (!host) return null;

  const forwarded = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto =
    forwarded ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");

  return `${proto}://${host}`;
}
