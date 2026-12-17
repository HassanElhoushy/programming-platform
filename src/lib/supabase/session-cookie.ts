/**
 * كوكي جلسة Supabase اسمه sb-<project>-auth-token، ولو طال يتقسّم
 * sb-...-auth-token.0. من غير أي كوكي بالشكل ده مفيش جلسة تتجدد،
 * ونداء getUser على كل زيارة للزائر رحلة زيادة.
 */
export function hasSupabaseAuthCookie(names: readonly string[]): boolean {
  return names.some((name) => name.startsWith("sb-") && name.includes("-auth-token"));
}
