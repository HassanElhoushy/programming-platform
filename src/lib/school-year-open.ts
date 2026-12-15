/**
 * اليوم نفسه لسه جوا الباقة. تاريخ فاضي يعني المدرّس لسه محدّدوش،
 * فالصلاحية الشاملة تفضل مفتوحة زي ما كانت قبل التاريخ.
 * المقارنة بتوقيت القاهرة، زي الدالة في قاعدة البيانات.
 *
 * الشهر واليوم رقمين دايماً. `day: "numeric"` بيطلع `2027-06-5`،
 * والمقارنة النصية ساعتها بتعتبر 30 يونيو أقدم من 5 يونيو.
 */
export function cairoDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function schoolYearIsOpen(endsOn: string | null, now = new Date()): boolean {
  if (!endsOn) return true;
  return endsOn.slice(0, 10) >= cairoDateKey(now);
}
