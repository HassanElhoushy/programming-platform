import { NextResponse, type NextRequest, type ProxyConfig } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * في Next.js 16 صار اسم هذا الملف proxy.ts بدلاً من middleware.ts.
 * الوظيفة هي نفسها: يعمل قبل كل طلب صفحة.
 *
 * مهمته هنا شيئان: تجديد جلسة Supabase (وهو ما يبقي الطالب مسجّلاً لشهور)،
 * وتحويل غير المسجّلين إلى صفحة الدخول. التحقق من الدور والصلاحيات ليس هنا
 * بل في layouts الخادم وفي RLS — الاعتماد على التحويل وحده ليس حماية.
 */

const AUTH_PAGES = ["/login", "/signup", "/forgot-password"];
/*
 * /reset-password مش من صفحات الدخول: جلسة الاسترجاع جلسة قائمة، ولو حوّلنا
 * المسجّل من هنا يرجع للرئيسية قبل ما يكتب كلمة السر. وهي عامة عشان الرابط
 * الميّت يشرح نفسه بدل ما يتبعت لصفحة الدخول من غير سبب.
 * /auth/callback لازم يفضل ببارامتراته. التحويل لصفحة الدخول بيمسحها.
 */
const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/icon",
  "/apple-icon",
  "/opengraph-image",
  "/manifest.webmanifest",
];

function matchesPath(pathname: string, paths: string[]) {
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /*
   * التقرير الأسبوعي مش جلسة طالب. التوكن بيتفحص في المسار نفسه.
   * لو سيّبناه يعدّي من هنا، الطلب من غير كوكي هيتحول لصفحة الدخول
   * والبوت مش هيشوف 404 ولا الأعداد.
   */
  if (pathname === "/api/ops-summary") {
    return NextResponse.next();
  }

  const { response, user } = await updateSession(request);

  const isPublic = matchesPath(pathname, PUBLIC_PATHS);
  const isAuthPage = matchesPath(pathname, AUTH_PAGES);

  if (!user && !isPublic && pathname !== "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config: ProxyConfig = {
  matcher: [
    /*
     * كل المسارات عدا الملفات الساكنة والصور — لا داعي لتجديد جلسة
     * على طلب أيقونة.
     */
    "/((?!_next/static|_next/image|favicon.ico|icon(?:/|$)|apple-icon(?:/|$)|opengraph-image(?:/|$)|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
