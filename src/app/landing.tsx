import Link from "next/link";

import { LogoWordmark } from "@/components/logo";
import { readCachedLandingFacts } from "@/lib/landing-cache";
import { landingFacts, type LandingFact } from "@/lib/landing-stats";

import { LandingHero } from "./landing-hero";
import { OfferGrid } from "./landing-offer";
import { YOUTUBE_CHANNEL, whatsappHref } from "./offer-config";

/**
 * أرقام مسار عربي واحد، مش مجموع المسارين. العدّ من القاعدة، ولو المفتاح
 * أو الشبكة وقعوا نرجّع آخر أرقام مكتوبة عشان الشريط ما يفضاش.
 */
async function readLandingFacts(): Promise<LandingFact[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return landingFacts(null);
  }
  try {
    return await readCachedLandingFacts();
  } catch {
    return landingFacts(null);
  }
}

const STEPS = {
  ar: [
    "اعمل حساب، واختار مسار عربي أو لغات. الدرس الأول مفتوح بالكامل: فيديوه وملفاته وتدريبه وامتحانه وبنك أسئلته.",
    "حوّل عن طريق إنستاباي أو فودافون كاش، وابعت صورة الإيصال على واتساب.",
    "بعد تأكيد الدفع، المنصة كاملة هتتفتحلك مباشرةً: شرح وتدريبات وامتحانات وبنك أسئلة. وغالبًا في نفس اليوم.",
  ],
  en: [
    "Create an account and choose the Arabic or Languages track. The first lesson is fully open: its video, files, practice, exam, and question bank.",
    "Transfer via InstaPay or Vodafone Cash, and send a photo of the receipt on WhatsApp.",
    "After payment is confirmed, the full platform opens for you right away: explanations, practices, exams, and a question bank. Usually the same day.",
  ],
} as const;

/** صفحة الزائر عربية. النص الإنجليزي هنا عشان تذييل المدرّس يفضل مطابق. */
const FOOTER = {
  ar: {
    bioBefore: "مهندس برمجيات، ومحاضر سابق في ",
    bioAfter: "، وخريج علوم الحاسب.",
    contact: "تواصل معايا",
    linkedin: "لينكدإن",
    youtube: "يوتيوب",
    whatsapp: "واتساب",
    rights: "جميع الحقوق محفوظة © 2026",
  },
  en: {
    bioBefore: "Software engineer, former Udacity instructor, and Computer Science graduate.",
    bioAfter: "",
    contact: "Contact me",
    linkedin: "LinkedIn",
    youtube: "YouTube",
    whatsapp: "WhatsApp",
    rights: "All rights reserved © 2026",
  },
} as const;

const LINKEDIN = "https://www.linkedin.com/in/hassanelhoushy/";

export async function Landing({ locale = "ar" }: { locale?: "ar" | "en" }) {
  const facts = await readLandingFacts();
  const footer = FOOTER[locale];
  const steps = STEPS[locale];
  return (
    <div className="relative min-h-dvh bg-page">
      <LandingHero facts={facts} locale={locale} />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5">
        <OfferGrid />

        <section className="py-20">
          <h2 className="font-display text-3xl text-ink sm:text-4xl">إزاي تشترك</h2>
          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step} className="relative">
                {i < steps.length - 1 ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-10 -end-6 hidden w-6 border-t border-dashed border-line md:block"
                  />
                ) : null}
                <div className="card relative h-full overflow-hidden p-6">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute end-4 top-1 text-5xl font-semibold text-ink/10"
                  >
                    0{i + 1}
                  </span>
                  <p className="relative mt-8 text-sm leading-relaxed text-ink sm:text-base">{step}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="pb-20">
          <div className="card relative overflow-hidden px-6 py-16 text-center">
            <div className="relative z-10 mx-auto max-w-xl">
              <h2 className="font-display text-3xl text-ink sm:text-4xl">جاهز تبدأ معانا؟</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-2">
                اعمل حساب وجرّب الدرس الأول بالكامل مجاناً، وبعدها فعّل باقي المسار في أي وقت.
              </p>
              <Link href="/signup" className="btn btn-primary mt-6">
                ابدأ بالدرس المجاني
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mt-16 border-t-[0.5px] border-line bg-page">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-6 sm:flex-row sm:items-start sm:justify-between">
          <div
            className="flex max-w-md flex-col items-start gap-2"
            lang={locale === "en" ? "en" : "ar"}
            dir={locale === "en" ? "ltr" : "rtl"}
          >
            <LogoWordmark locale={locale} />
            <p className="text-sm leading-relaxed text-ink-2">
              {locale === "en" ? (
                footer.bioBefore
              ) : (
                <>
                  <span>{footer.bioBefore}</span>
                  <bdi dir="ltr">Udacity</bdi>
                  <span>{footer.bioAfter}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="flex flex-wrap items-center gap-1">
              <a
                href={LINKEDIN}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center pe-2 text-[15px] font-semibold text-ink"
              >
                {footer.contact}
              </a>
              <a
                href={whatsappHref()}
                target="_blank"
                rel="noreferrer"
                aria-label={footer.whatsapp}
                className="inline-flex size-11 items-center justify-center text-ink"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="size-5">
                  <path
                    fill="currentColor"
                    d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37s-1.04 1.02-1.04 2.48 1.06 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41"
                  />
                </svg>
              </a>
              <a
                href={LINKEDIN}
                target="_blank"
                rel="noreferrer"
                aria-label={footer.linkedin}
                className="inline-flex size-11 items-center justify-center text-ink"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="size-5">
                  <path
                    fill="currentColor"
                    d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.73V1.73C24 .77 23.21 0 22.23 0z"
                  />
                </svg>
              </a>
              <a
                href={YOUTUBE_CHANNEL}
                target="_blank"
                rel="noreferrer"
                aria-label={footer.youtube}
                className="inline-flex size-11 items-center justify-center text-ink"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="size-5">
                  <path
                    fill="currentColor"
                    d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8zM9.75 15.57V8.43L15.84 12l-6.09 3.57z"
                  />
                </svg>
              </a>
            </div>
            <p className="text-xs leading-relaxed text-ink-3">{footer.rights}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
