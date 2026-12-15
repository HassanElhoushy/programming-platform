import type { ContentTrack } from "@/lib/types";

/** نفس رقم صفحة الانتظار. الرسالة الجاهزة تتغيّر حسب السبب، والزر واحد. */
const WHATSAPP_PHONE = "201501584998";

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
    `عملت حساب على منصة البرمجة برقم ${input.phone}${email ? ` والإيميل ${email}` : ""}، ومحتاج تفعيل الحساب.`,
  ].join(" ");
  return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(text)}`;
}
