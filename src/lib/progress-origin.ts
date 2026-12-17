/**
 * اتجاه شريط النقرة. صفحة الدخول فيها حقول dir=ltr للبريد،
 * فلو خدنا آخر عنصر dir في الصفحة الشريط يطلع من الشمال والصفحة عربي.
 * الاتجاه هو غلاف التطبيق (أقرب dir لـ main)، وبعدين html.
 */
export function progressOrigin(
  shellDir: string | null | undefined,
  documentDir: string | null | undefined,
): "left" | "right" {
  const dir = shellDir || documentDir;
  return dir === "ltr" ? "left" : "right";
}
