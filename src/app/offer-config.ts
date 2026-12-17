/**
 * سعر الباقة الأساسية بالجنيه المصري، دفعة واحدة لحد آخر امتحان في السنة.
 * غيّر هذا الرقم فقط — بطاقة الباقة وخطوات الاشتراك والأسئلة ولوحة التفعيل بتقرأه.
 */
export const BASIC_PRICE_EGP = 600;

/** رقم واتساب المدرّس، بصيغة دولية من غير +. الروابط كلها تعدّي من هنا. */
export const WHATSAPP_E164 = "201501584998";

/** نفس الرقم بالصيغة المحلية، للعرض في الصفحة. */
export const WHATSAPP_LOCAL = WHATSAPP_E164.replace(/^20/, "0");

export const YOUTUBE_CHANNEL = "https://www.youtube.com/@EngHassanElhoushy";

/**
 * طرق دفع الباقة الأساسية. الأرقام والأسماء هنا فقط، عشان صفحة الزائر
 * ولوحة تفعيل الطالب يقروا نفس الحاجة.
 * إنستاباي هو الطريق المفضّل، وفودافون كاش بديل لو إنستاباي مش متاح.
 */
export const PAYMENT_METHODS = [
  {
    id: "instapay",
    preferred: true,
    number: "01501584998",
    accountName: "Hassan A********* H***** H*****",
    accountNameEn: "Hassan A********* H***** H*****",
    labelAr: "إنستاباي",
    labelEn: "InstaPay",
  },
  {
    id: "vodafone_cash",
    preferred: false,
    number: "01098419964",
    accountName: "مروان",
    accountNameEn: "Marwan",
    labelAr: "فودافون كاش",
    labelEn: "Vodafone Cash",
  },
] as const;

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
