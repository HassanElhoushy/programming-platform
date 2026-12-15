/**
 * سعر الباقة الأساسية بالجنيه المصري.
 * غيّر هذا الرقم فقط — الهيرو والباقات وخطوات الاشتراك وصفحة الانتظار كلها بتقرأه.
 */
export const BASIC_PRICE_EGP = 500;

/** رقم واتساب الموجود أصلًا على الصفحة. الروابط كلها تعدّي من هنا. */
export const WHATSAPP_E164 = "201501584998";

export const YOUTUBE_CHANNEL = "https://www.youtube.com/@EngHassanElhoushy";

/**
 * اهتمام بالباقة المميزة. الحجز مقفول، من غير ما نقول إنه ممتلئ
 * ومن غير ذكر غياب المدرّس أو رجوعه.
 */
export const PREMIUM_INTEREST_TEXT =
  "السلام عليكم، أنا مهتم بالباقة المميزة: الحصة الأسبوعية والمتابعة على واتساب. لما الحجز يفتح، بلغوني.";

export function whatsappHref(text?: string) {
  const base = `https://wa.me/${WHATSAPP_E164}`;
  if (!text) return base;
  return `${base}?text=${encodeURIComponent(text)}`;
}
