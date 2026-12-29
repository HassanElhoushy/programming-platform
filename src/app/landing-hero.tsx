import Image from "next/image";
import Link from "next/link";

import { LogoWordmark } from "@/components/logo";
import { StickyHeader } from "@/components/sticky-header";
import { ThemeToggle } from "@/components/theme-toggle";
import type { LandingFact } from "@/lib/landing-stats";

const COPY = {
  ar: {
    tag: "الصف الثاني الثانوي · البكالوريا المصرية",
    title: "البرمجة والذكاء الاصطناعي",
    withName: "مع حسن الحوشي",
    leadStart: "افهم المادة، حِلّ عليها، وادخل الامتحان",
    leadEnd: "وإنت جاهز.",
    tracks: "للمسارين العربي واللغات",
    start: "ابدأ بالدرس المجاني",
    account: "عندي حساب",
    login: "تسجيل الدخول",
    signup: "حساب جديد",
    photoAlt: "حسن الحوشي",
  },
  en: {
    tag: "2nd Secondary · Egyptian Baccalaureate",
    title: "Programming & AI",
    withName: "with Hassan Elhoushy",
    leadStart: "Understand the subject, practice it, and walk into the exam",
    leadEnd: "ready.",
    tracks: "For the Arabic and Languages tracks",
    start: "Start with the free lesson",
    account: "I have an account",
    login: "Log in",
    signup: "New account",
    photoAlt: "Hassan Elhoushy",
  },
} as const;

export function LandingHero({
  facts,
  locale = "ar",
}: {
  facts: LandingFact[];
  locale?: "ar" | "en";
}) {
  const copy = COPY[locale];

  return (
    <>
      <StickyHeader>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3">
          <LogoWordmark locale={locale} />
          <div className="flex items-center gap-2">
            <ThemeToggle locale={locale} />
            <Link href="/login" className="btn btn-secondary hidden text-sm sm:inline-flex">
              {copy.login}
            </Link>
            <Link href="/signup" className="btn btn-primary text-sm">
              {copy.signup}
            </Link>
          </div>
        </div>
      </StickyHeader>

      <section className="relative overflow-x-clip bg-page">
        <div className="relative mx-auto grid w-full max-w-6xl items-end gap-6 px-4 pb-8 pt-2 sm:px-6 lg:grid-cols-2 lg:items-stretch lg:gap-8 lg:pb-0 lg:pt-6">
          <div className="relative z-10 order-1 flex flex-col pb-2 lg:order-1 lg:justify-between lg:pb-8 lg:pt-3">
            <div className="pt-2 sm:pt-6 lg:pt-7">
              <p className="text-sm font-semibold text-ink-2 sm:text-base">{copy.tag}</p>
              <h1 className="font-display mt-3 text-[2.55rem] leading-[1.12] text-ink sm:text-[3.15rem] lg:text-[4.15rem] lg:leading-[1.08]">
                {copy.title}
              </h1>
              <p className="font-display mt-2 text-[2.05rem] leading-[1.15] text-brand sm:text-[2.6rem] lg:text-[3.25rem]">
                {copy.withName}
              </p>
              <p className="mt-5 max-w-xl text-xl font-semibold leading-snug text-ink sm:text-2xl lg:text-[1.7rem]">
                <span className="block text-pretty">{copy.leadStart}</span>
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span>{copy.leadEnd}</span>
                  <span className="text-sm font-medium leading-snug text-ink-2 sm:text-base">{copy.tracks}</span>
                </span>
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/signup" className="btn btn-primary px-5 py-2.5 text-base">
                  {copy.start}
                </Link>
                <Link href="/login" className="btn btn-secondary px-5 py-2.5 text-base">
                  {copy.account}
                </Link>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 border-t-[0.5px] border-line sm:mt-2 sm:grid-cols-4 lg:mt-10">
              {facts.map((fact, i) => (
                <div
                  key={fact.label}
                  className={
                    i === facts.length - 1
                      ? "px-3 py-4 sm:px-4 sm:py-5"
                      : "border-e-[0.5px] border-line px-3 py-4 max-sm:even:border-e-0 max-sm:[&:nth-child(-n+2)]:border-b-[0.5px] max-sm:[&:nth-child(-n+2)]:border-line sm:px-4 sm:py-5"
                  }
                >
                  <dd className="tnum text-2xl font-semibold text-ink sm:text-3xl">{fact.value}</dd>
                  <dt className="mt-1 text-xs text-ink-2 sm:text-sm">{fact.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative order-2 mx-auto h-[390px] w-full max-w-[380px] overflow-visible sm:h-[470px] sm:max-w-[460px] lg:h-[640px] lg:max-w-none">
            <div
              aria-hidden
              className="absolute bottom-0 left-1/2 h-full w-[78%] -translate-x-1/2 rounded-t-full bg-brand sm:w-[76%] lg:w-[74%]"
            />
            <Image
              src="/brand/hassan-cutout.webp"
              alt={copy.photoAlt}
              width={900}
              height={1320}
              priority
              sizes="(min-width: 1024px) 460px, (min-width: 640px) 380px, 320px"
              className="absolute bottom-0 left-[43%] z-[2] h-[93%] w-auto max-w-none -translate-x-1/2 object-contain object-bottom sm:left-[42.5%] lg:left-[42%] lg:h-[94%]"
            />
            <span className="hero-chip left-[9%] top-[18%] -rotate-6 max-sm:px-2 max-sm:text-sm sm:left-[10%] lg:left-[11%]">{`{ }`}</span>
            <span className="hero-chip right-[3%] top-[36%] rotate-6 max-sm:px-2 max-sm:text-sm">&lt;/&gt;</span>
            <span className="hero-chip right-[5%] bottom-[18%] -rotate-3 text-brand max-sm:px-2 max-sm:text-sm">
              if
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
