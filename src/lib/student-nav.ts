import type { UiLocale } from "@/lib/format";

export interface StudentNavItem {
  href: string;
  label: string;
}

const BASE: Record<UiLocale, StudentNavItem[]> = {
  ar: [
    { href: "/dashboard", label: "الرئيسية" },
    { href: "/content", label: "المحتوى" },
    { href: "/bank", label: "بنك الأسئلة" },
    { href: "/results", label: "النتائج" },
  ],
  en: [
    { href: "/dashboard", label: "Home" },
    { href: "/content", label: "Content" },
    { href: "/bank", label: "Question bank" },
    { href: "/results", label: "Results" },
  ],
};

export function studentNav(locale: UiLocale): StudentNavItem[] {
  return BASE[locale].map((item) => ({ ...item }));
}
