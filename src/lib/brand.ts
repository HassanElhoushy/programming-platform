import type { Metadata } from "next";

/**
 * الاسم الظاهر وبيانات محركات البحث.
 * اسم الحزمة والمسارات ومتغيرات البيئة تبقى programming-platform.
 * «البرمجة والذكاء الاصطناعي» اسم المادة في منهج البكالوريا، ويبقى في العناوين والوصف.
 */
export const brand = {
  ar: {
    short: "منصة الحوشي",
    full: "منصة الحوشي للبرمجة والذكاء الاصطناعي",
    title: "منصة الحوشي — منصة البرمجة والذكاء الاصطناعي للصف الثاني الثانوي",
    titleTemplate: "%s | منصة الحوشي",
    description:
      "منصة الحوشي مكان المذاكرة والحل لطلبة الصف الثاني الثانوي. منصة البرمجة والذكاء الاصطناعي للصف الثاني الثانوي (بكالوريا) فيها مسار عربي ومسار لغات، والدرس الأول مفتوح بالكامل: فيديوه وملفاته وتدريبه وامتحانه وبنك أسئلته.",
  },
  en: {
    short: "Elhoushy Platform",
    full: "Elhoushy Platform — Programming & AI",
    title: "Elhoushy Platform — Programming & AI for 2nd Secondary",
    titleTemplate: "%s | Elhoushy Platform",
    description:
      "Study and practice on Elhoushy Platform. Programming & AI for 2nd Secondary (Baccalaureate) includes an Arabic track and a language track. Lesson 1 is completely open to try: its video and files, practice set, exam, and question bank.",
  },
} as const;

export function pageTitle(page: string, locale: "ar" | "en"): string {
  return brand[locale].titleTemplate.replace("%s", page);
}

const arabicGraph = {
  title: { absolute: brand.ar.title },
  description: brand.ar.description,
  siteName: brand.ar.short,
  locale: "ar_EG",
  type: "website" as const,
};

const arabicTwitter = {
  card: "summary" as const,
  title: { absolute: brand.ar.title },
  description: brand.ar.description,
};

/** عنوان ووصف الصفحة العامة. العنوان المطلق لا يدخله قالب الصفحات الداخلية. */
export const publicMetadata: Metadata = {
  title: { absolute: brand.ar.title },
  description: brand.ar.description,
  applicationName: brand.ar.short,
  openGraph: arabicGraph,
  twitter: arabicTwitter,
};

/** بيانات الجذر: العنوان الافتراضي، وقالب الصفحات العربية. */
export const rootMetadata: Metadata = {
  ...publicMetadata,
  title: {
    default: brand.ar.title,
    template: brand.ar.titleTemplate,
  },
  appleWebApp: {
    capable: false,
    title: brand.ar.short,
  },
};

function graph(title: string, locale: "ar" | "en"): Metadata {
  const copy = brand[locale];
  return {
    title: { absolute: title },
    description: copy.description,
    applicationName: copy.short,
    openGraph: {
      title: { absolute: title },
      description: copy.description,
      siteName: copy.short,
      locale: locale === "en" ? "en_US" : "ar_EG",
      type: "website",
    },
    twitter: {
      card: "summary",
      title: { absolute: title },
      description: copy.description,
    },
  };
}

/**
 * عنوان طالب لغات يتجاهل قالب العربية.
 * الصفحات بلا عنوان خاص ترث عنوان المنصة الإنجليزي من هنا.
 */
export function englishShellMetadata(): Metadata {
  return graph(brand.en.title, "en");
}

/** عنوان صفحة طالب. العربي يُكمَل بقالب الجذر، والإنجليزي عنوان مطلق. */
export function studentPageMetadata(pageAr: string, pageEn: string, en: boolean): Metadata {
  if (!en) return { title: pageAr };
  return graph(pageTitle(pageEn, "en"), "en");
}
