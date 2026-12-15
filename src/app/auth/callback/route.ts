import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * الرابط الراجع من رسالة استرجاع كلمة السر.
 *
 * عميل السيرفر هنا على PKCE زي باقي المشروع: resetPasswordForEmail يحفظ
 * مُحقّق الكود في كوكي، والقالب الافتراضي يرجع ?code= ويتبدّل بـ
 * exchangeCodeForSession. قالب الرسالة العربي يرجّع token_hash ويتبدّل
 * بـ verifyOtp، فاللينك يفتح من الموبايل مش بس من المتصفح اللي طلبه.
 *
 * الكوكيز تتكتب على رد التحويل نفسه، بنفس ترتيب proxy.ts.
 * المسار عام هناك، وإلا التحويل لصفحة الدخول كان هيمسح الكود قبل ما نوصله.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const successUrl = new URL("/reset-password", url.origin);
  const failureUrl = new URL("/forgot-password?error=link", url.origin);

  if (url.searchParams.get("error") || (!code && !(tokenHash && type === "recovery"))) {
    return NextResponse.redirect(failureUrl);
  }

  let response = NextResponse.redirect(successUrl);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.redirect(successUrl);
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({
        type: "recovery",
        token_hash: tokenHash ?? "",
      });

  if (error) return NextResponse.redirect(failureUrl);

  return response;
}
