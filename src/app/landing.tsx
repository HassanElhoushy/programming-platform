import Link from "next/link";

import { LogoWordmark } from "@/components/logo";
import { readCachedLandingFacts } from "@/lib/landing-cache";
import { landingFacts, type LandingFact } from "@/lib/landing-stats";

import { LandingHero } from "./landing-hero";
import { OfferGrid } from "./landing-offer";
import { BASIC_PRICE_EGP, PAYMENT_METHODS, YOUTUBE_CHANNEL } from "./offer-config";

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

const paymentLabels = PAYMENT_METHODS.map((method) => method.labelAr).join(" أو ");

const STEPS = [
  "اعمل حساب، واختار مسار عربي أو لغات. الدرس الأول مفتوح بالكامل: فيديوه وملفاته وتدريبه وامتحانه وبنك أسئلته.",
  `حوّل ${BASIC_PRICE_EGP} جنيه عن طريق ${paymentLabels}.`,
  "ابعت صورة الإيصال على واتساب. التفعيل بعد تأكيد الدفع، وغالباً في نفس اليوم.",
];

/** صفحة الزائر عربية. النص الإنجليزي هنا عشان تذييل المدرّس يفضل مطابق. */
const FOOTER = {
  ar: {
    bioBefore: "مهندس برمجيات، ومحاضر سابق في ",
    bioAfter: "، وخريج علوم الحاسب.",
    contact: "تواصل معايا",
    linkedin: "لينكدإن",
    youtube: "يوتيوب",
    rights: "جميع الحقوق محفوظة © 2026",
  },
  en: {
    bioBefore: "Software engineer, former Udacity instructor, and Computer Science graduate.",
    bioAfter: "",
    contact: "Contact me",
    linkedin: "LinkedIn",
    youtube: "YouTube",
    rights: "All rights reserved © 2026",
  },
} as const;

const LINKEDIN = "https://www.linkedin.com/in/hassanelhoushy/";

export async function Landing({ locale = "ar" }: { locale?: "ar" | "en" }) {
  const facts = await readLandingFacts();
  const footer = FOOTER[locale];
  return (
    <div className="relative min-h-dvh bg-page">
      <LandingHero facts={facts} locale={locale} />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5">
        <OfferGrid />

        <section className="py-20">
          <h2 className="font-display text-3xl text-ink sm:text-4xl">إزاي تشترك</h2>
          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step} className="relative">
                {i < STEPS.length - 1 ? (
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
            </div>
            <p className="text-xs leading-relaxed text-ink-3">{footer.rights}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
