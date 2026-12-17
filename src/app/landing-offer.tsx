import Link from "next/link";
import {
  ChartColumn,
  ClipboardCheck,
  FileText,
  Library,
  MessageCircle,
  PenLine,
  Play,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import {
  BASIC_PRICE_EGP,
  PREMIUM_INTEREST_TEXT,
  YOUTUBE_CHANNEL,
  whatsappHref,
} from "./offer-config";
import { Reveal } from "./landing-reveal";

/**
 * العرض باقتان.
 * الأساسية: وصول كامل لمسار الطالب لحد آخر امتحان، من غير حصة أسبوعية
 * ومن غير متابعة واتساب شخصية. الاتنين دول للباقة المميزة بس.
 */

type Feature = {
  icon: LucideIcon;
  title: string;
  body: ReactNode;
};

const BASIC_FEATURES: Feature[] = [
  {
    icon: Play,
    title: "فيديو الدرس",
    body: (
      <>
        شرح كل درس، وموجود كمان على{" "}
        <a
          href={YOUTUBE_CHANNEL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-slate-900 underline-offset-4 hover:underline"
        >
          قناة اليوتيوب
        </a>
        .
      </>
    ),
  },
  {
    icon: FileText,
    title: "شرح الدرس",
    body: "ملف شرح مفصل لكل درس، على المنصة.",
  },
  {
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات",
    body: "تصحيح تلقائي. التدريب أسئلة كتاب المدرسة، والامتحان بمستوى أعلى عشان يقيس فهمك.",
  },
  {
    icon: Library,
    title: "بنك أسئلة",
    body: "أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
  },
  {
    icon: PenLine,
    title: "تصحيح المقالي",
    body: "المقالي بيتصحّح، وتوصلك ملاحظة على إجابتك.",
  },
  {
    icon: ChartColumn,
    title: "النتائج والتقدّم",
    body: "درجاتك ومستواك في مسارك، في مكان واحد.",
  },
];

const PREMIUM_FEATURES: Feature[] = [
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "حصة كل أسبوع لشرح الدرس ومراجعة مستواك.",
  },
  {
    icon: MessageCircle,
    title: "متابعة على واتساب",
    body: "متابعة شخصية على واتساب خلال الاشتراك الشهري.",
  },
];

function FeatureList({ items }: { items: Feature[] }) {
  return (
    <ul className="mt-6 flex flex-col gap-4">
      {items.map((item) => (
        <li key={item.title} className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-900">
            <item.icon className="size-4" strokeWidth={1.5} />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
            <span className="mt-0.5 block text-sm leading-relaxed text-slate-600">{item.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function OfferGrid() {
  return (
    <section id="packages" className="py-20">
      <h2 className="text-3xl font-bold text-slate-900">الباقات</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
        الدرس الأول مفتوح بالكامل بعد التسجيل: فيديوه وملفاته وتدريبه وامتحانه وبنك أسئلته.
        الباقة الأساسية دفعة واحدة لحد آخر امتحان في السنة الدراسية، والمميزة اشتراك شهري
        بيضيف الحصة الأسبوعية والمتابعة على واتساب.
      </p>

      <div className="mt-10 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Reveal>
          <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-8">
            <p className="text-sm font-medium text-slate-500">الباقة الأساسية</p>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
              <span className="tnum text-4xl font-semibold tracking-tight text-slate-900">
                {BASIC_PRICE_EGP}
              </span>
              <span className="text-base text-slate-600">جنيه</span>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              دفعة واحدة، سارية لحد آخر امتحان في السنة الدراسية دي.
            </p>
            <p className="mt-5 text-sm leading-relaxed text-slate-600">
              وصول كامل لمسارك، عربي أو لغات. الشرح والتدريب والامتحان من إعداد المدرّس،
              والنتيجة والتقدّم من حسابك.
            </p>
            <FeatureList items={BASIC_FEATURES} />
            <div className="pt-6">
              <p className="text-sm leading-relaxed text-slate-600">
                الدرس الأول مفتوح بالكامل بعد التسجيل، قبل أي دفع.
              </p>
              <Link href="/signup" className="btn btn-primary mt-4 w-full">
                ابدأ بالدرس المجاني
              </Link>
            </div>
          </article>
        </Reveal>

        <Reveal delay={70}>
          <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-8">
            <p className="text-sm font-medium text-slate-500">الباقة المميزة</p>
            <p className="mt-3 text-4xl font-semibold tracking-tight text-slate-900">شهرياً</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              كل محتوى الأساسية، وزيادة حصة لايف كل أسبوع ومتابعة شخصية على واتساب.
            </p>
            <FeatureList items={PREMIUM_FEATURES} />
            <div className="pt-6">
              <div className="border-t border-slate-200 pt-5">
                <p className="text-sm leading-relaxed text-slate-700">
                  الحجز مقفول حالياً، سجّل اهتمامك وهنبلغك أول ما يفتح
                </p>
                <a
                  href={whatsappHref(PREMIUM_INTEREST_TEXT)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary mt-4 w-full"
                >
                  <MessageCircle className="size-4" strokeWidth={1.5} />
                  سجّل اهتمامك على واتساب
                </a>
              </div>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
