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

export function studentNav(locale: UiLocale, assistant: boolean): StudentNavItem[] {
  const items = BASE[locale].map((item) => ({ ...item }));
  if (!assistant) return items;
  const ask: StudentNavItem =
    locale === "en" ? { href: "/study", label: "Ask" } : { href: "/study", label: "اسأل" };
  const contentAt = items.findIndex((item) => item.href === "/content");
  items.splice(contentAt + 1, 0, ask);
  return items;
}
