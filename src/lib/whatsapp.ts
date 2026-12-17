import { BASIC_PRICE_EGP, whatsappHref } from "@/app/offer-config";
import { brand } from "@/lib/brand";
import type { ContentTrack } from "@/lib/types";

/**
 * رسالة التفعيل جاهزة مع الإيصال. النص بالعربي لأن المدرّس بيقرأ الرسالة،
 * حتى لو واجهة الطالب إنجليزي. الرقم والسعر من إعداد العرض، مش مكتوبين هنا.
 */
export function activationWhatsAppHref(input: {
  fullName: string;
  phone: string;
  track: ContentTrack;
  email: string | null;
}): string {
  const trackLabel = input.track === "en" ? "لغات" : "عربي";
  const email = input.email?.trim();
  const text = [
    `السلام عليكم، أنا ${input.fullName.trim()}، طالب ${trackLabel}.`,
    `عملت حساب على ${brand.ar.short} برقم ${input.phone}${email ? ` والإيميل ${email}` : ""}.`,
    `ببعت إيصال دفع الباقة الأساسية (${BASIC_PRICE_EGP} جنيه) عشان يتفعّل الحساب بعد تأكيد الدفع.`,
  ].join(" ");
  return whatsappHref(text);
}
