/**
 * المساعد للطالب المفعّل فقط.
 * حساب pending — حتى لو الدرس الأول متفتح له تجربة — مش داخل.
 */

export function canUseStudyAssistant(
  profile: { role: string; status: string },
  configured: boolean,
): boolean {
  return configured && profile.role === "student" && profile.status === "active";
}
