import Image from "next/image";
import Link from "next/link";

import { LogoWordmark } from "@/components/logo";
import { brand } from "@/lib/brand";
import { readCachedLandingFacts } from "@/lib/landing-cache";
import { landingFacts, type LandingFact } from "@/lib/landing-stats";

import { LandingField } from "./landing-field";
import { OfferGrid } from "./landing-offer";
import { Reveal } from "./landing-reveal";
import { BASIC_PRICE_EGP, PAYMENT_METHODS, YOUTUBE_CHANNEL, whatsappHref } from "./offer-config";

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

/** صفحة الزائر عربية. النص الإنجليزي هنا عشان النبذة تفضل مطابقة لو اتعرضت بالإنجليزي. */
const INSTRUCTOR = {
  ar: {
    heading: "نبذة عنّي",
    name: "حسن الحوشي",
    bio: `أنا حسن الحوشي، خريج Computer Science ومدرب سابق في Udacity. أسّست ${brand.ar.short} لطلبة البكالوريا المصرية في المسارين العربي واللغات. الشرح والتدريبات والامتحانات من إعدادي، وعلى المنصة تذاكر وتحل وتتابع نتيجتك.`,
    photoAlt: "حسن الحوشي",
    linkedin: "لينكدإن",
    youtube: "يوتيوب",
    badge: "مهندس برمجيات • مدرب معتمد",
  },
  en: {
    heading: "About Me",
    name: "Hassan Elhoushy",
    bio: `I'm Hassan Elhoushy, a Computer Science graduate and former Udacity trainer. I founded ${brand.en.short} for Egyptian 2nd-secondary Baccalaureate students in both the Arabic and Languages tracks. I prepared the explanations, trainings, and exams myself, and on the platform you study, practice, and track your results.`,
    photoAlt: "Hassan Elhoushy",
    linkedin: "LinkedIn",
    youtube: "YouTube",
    badge: "Software engineer • Certified trainer",
  },
} as const;

export async function Landing({ locale = "ar" }: { locale?: "ar" | "en" }) {
  const facts = await readLandingFacts();
  const instructor = INSTRUCTOR[locale];
  const en = locale === "en";
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <LandingField tone="light" />
      <header className="relative z-20 border-b-[0.5px] border-line bg-page">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-5 py-4">
          <LogoWordmark />
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost text-sm">
              تسجيل الدخول
            </Link>
            <Link href="/signup" className="btn btn-primary text-sm">
              حساب جديد
            </Link>
          </div>
        </div>
      </header>
      <div data-band className="on-band relative z-10 bg-band text-band-ink">
        <LandingField tone="dark" />

        <div className="relative z-10 mx-auto w-full max-w-3xl px-5 pb-16 pt-12 sm:pt-16">
          <p className="inline-flex rounded-[6px] border-[0.5px] border-band-line px-2.5 py-1 text-xs text-band-ink-2">
            الصف الثاني الثانوي · البكالوريا المصرية
          </p>
          <h1 className="mt-5 text-[2.1rem] font-semibold leading-[1.12] tracking-tight text-band-ink sm:text-5xl lg:text-6xl">
            البرمجة والذكاء الاصطناعي
            <span className="mt-2 block text-band-ink-2">
              <span className="block">شرح وتدريب وامتحان</span>
              <span className="mt-1 block">للمسارين العربي واللغات</span>
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-sm leading-relaxed text-band-ink-2 sm:text-base">
            نقدم لك شرحاً دقيقاً، تدريبات وامتحانات، وبنك أسئلة يقيس مستواك الحقيقي، لطلاب
            المسارين العربي واللغات.
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Link href="/signup" className="btn btn-invert">
              ابدأ بالدرس المجاني
            </Link>
            <Link href="/login" className="btn btn-invert-ghost">
              عندي حساب
            </Link>
          </div>

          <dl className="mt-12 grid grid-cols-2 border-t-[0.5px] border-band-line sm:grid-cols-4">
            {facts.map((fact, i) => (
              <div
                key={fact.label}
                className={
                  i === facts.length - 1
                    ? "px-4 py-5"
                    : "border-e-[0.5px] border-band-line px-4 py-5 max-sm:even:border-e-0 max-sm:[&:nth-child(-n+2)]:border-b-[0.5px]"
                }
              >
                <dd className="tnum text-3xl font-semibold text-band-ink">{fact.value}</dd>
                <dt className="mt-1 text-xs text-band-ink-2">{fact.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5">
        <section id="teacher" className="py-20" lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"}>
          <h2 className="text-3xl font-bold text-slate-900">{instructor.heading}</h2>
          <div className="mt-10 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all duration-200 hover:border-slate-300 hover:shadow-md md:p-8">
            <Reveal className="grid items-center gap-8 md:grid-cols-12">
              <div className="text-center md:col-span-7 md:text-start">
                <p className="text-3xl font-bold tracking-tight text-slate-900">{instructor.name}</p>
                <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">{instructor.bio}</p>
                <div className="mt-6 flex flex-row flex-wrap justify-center gap-3 md:justify-start">
                  <a
                    href="https://www.linkedin.com/in/hassanelhoushy/"
                    target="_blank"
                    rel="noreferrer"
                    className="btn bg-slate-900 text-white hover:bg-slate-800"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
                      <path
                        fill="currentColor"
                        d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.73V1.73C24 .77 23.21 0 22.23 0z"
                      />
                    </svg>
                    {instructor.linkedin}
                  </a>
                  <a
                    href={YOUTUBE_CHANNEL}
                    target="_blank"
                    rel="noreferrer"
                    className="btn border-slate-200 bg-white text-slate-900 hover:border-slate-300"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
                      <path
                        fill="currentColor"
                        d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8zM9.75 15.57V8.43L15.84 12l-6.09 3.57z"
                      />
                    </svg>
                    {instructor.youtube}
                  </a>
                </div>
              </div>
              <div className="relative mx-auto w-fit max-md:order-first md:col-span-5">
                <div className="relative h-64 w-64 overflow-hidden rounded-full bg-slate-100 md:h-72 md:w-72">
                  <Image
                    src="/hassan.png"
                    alt={instructor.photoAlt}
                    fill
                    sizes="(min-width: 768px) 288px, 256px"
                    className="object-cover object-top"
                  />
                </div>
                <span className="absolute bottom-4 right-2 z-10 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-4 py-2 text-xs font-medium text-slate-800 shadow-md md:right-0 md:translate-x-1/2">
                  {instructor.badge}
                </span>
              </div>
            </Reveal>
          </div>
        </section>

        <OfferGrid />

        <section className="py-20">
          <h2 className="text-3xl font-bold text-slate-900">إزاي تشترك</h2>
          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <Reveal key={step} as="li" delay={i * 70} className="relative">
                {i < STEPS.length - 1 ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-10 -end-6 hidden w-6 border-t border-dashed border-slate-200 md:block"
                  />
                ) : null}
                <div className="card relative h-full overflow-hidden p-6 transition-all duration-200 hover:border-slate-300 hover:shadow-md">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute end-4 top-1 text-5xl font-semibold text-slate-900/10"
                  >
                    0{i + 1}
                  </span>
                  <p className="relative mt-8 text-sm leading-relaxed text-ink sm:text-base">{step}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </section>

        <section className="pb-20">
          <div className="on-band relative overflow-hidden rounded-3xl bg-[#16212c] px-6 py-16 text-center text-white">
            <LandingField tone="dark" />
            <div className="relative z-10 mx-auto max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">جاهز تبدأ معانا؟</h2>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                اعمل حساب وجرّب الدرس الأول بالكامل مجاناً، وبعدها فعّل باقي المسار في أي وقت.
              </p>
              <Link href="/signup" className="btn btn-invert mt-6">
                ابدأ بالدرس المجاني
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mt-16 border-t-[0.5px] border-line bg-page">
        <div className="mx-auto flex w-full max-w-5xl items-start justify-between gap-6 px-5 py-5">
          <div className="flex flex-col items-start gap-1">
            <LogoWordmark />
            <p className="text-xs leading-relaxed text-ink-3">{brand.ar.full}</p>
            <p className="text-xs leading-relaxed text-ink-3">
              الصف الثاني الثانوي · البكالوريا المصرية
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <a
              href={whatsappHref()}
              target="_blank"
              rel="noreferrer"
              aria-label="للتواصل على واتساب"
              className="inline-flex h-7 items-center gap-2 text-ink"
            >
              <svg viewBox="0 0 24 24" aria-hidden className="size-5 text-accent">
                <path
                  fill="currentColor"
                  d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
                />
              </svg>
              <span className="text-[15px] font-semibold">للتواصل</span>
            </a>
            <p className="text-xs leading-relaxed text-ink-3">جميع الحقوق محفوظة © 2026</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
