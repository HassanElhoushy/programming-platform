import { ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { Reveal } from "./landing-reveal";

const OFFER: {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
  span: 2 | 4 | 6;
  dark?: boolean;
  preview?: boolean;
  banner?: boolean;
}[] = [
  {
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات وبنك أسئلة",
    body: "التدريب أسئلة كتاب المدرسة. الامتحان أسئلة بمستوى أعلى، عشان تقيس فهمك. البنك أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
    span: 4,
    preview: true,
  },
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "المدرّس بيشرح الدرس كامل، ويتابع مستواك، ويديك فيدباك على أدائك.",
    span: 2,
    dark: true,
  },
  {
    icon: FileText,
    title: "شرح الدرس",
    body: "ملف شرح مفصل لكل درس، على المنصة.",
    span: 2,
  },
  {
    icon: Play,
    title: "فيديو الدرس",
    body: "شرح كل درس على قناة اليوتيوب.",
    href: "https://www.youtube.com/@EngHassanElhoushy",
    span: 2,
  },
  {
    icon: PenLine,
    title: "تصحيح المقالي",
    body: "المقالي يراجعه المدرّس بنفسه، ويكتب لك ملاحظته على إجابتك.",
    span: 2,
  },
  {
    icon: MessageCircle,
    title: "واتساب",
    body: "بتكلّم المدرّس في أي وقت، وهو بيرد عليك ويفضل متابعك.",
    span: 6,
    banner: true,
  },
];

function OfferCard({
  item,
}: {
  item: (typeof OFFER)[number];
}) {
  const dark = item.dark;
  const icon = (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl",
        dark ? "bg-white/10 text-white" : "bg-slate-100 text-slate-900",
      )}
    >
      <item.icon className="size-4" strokeWidth={1.5} />
    </span>
  );
  const inner = item.banner ? (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
      {icon}
      <p className="text-base font-semibold text-ink">{item.title}</p>
      <p className="text-sm leading-relaxed text-ink-2 md:flex-1">{item.body}</p>
    </div>
  ) : (
    <>
      {icon}
      <p className={cn("mt-4 text-base font-semibold", dark ? "text-white" : "text-ink")}>{item.title}</p>
      <p className={cn("mt-2 text-sm leading-relaxed", dark ? "text-white/75" : "text-ink-2")}>{item.body}</p>
      {item.preview ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">امتحان الدرس</p>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-white">تصحيح فوري</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-2/3 rounded-full bg-slate-900" />
          </div>
        </div>
      ) : null}
    </>
  );
  const className = cn(
    "card block h-full p-5 transition hover:shadow-md",
    dark
      ? "border-white/10 bg-slate-900 text-white hover:border-white/25"
      : "hover:border-slate-300",
  );
  return item.href ? (
    <a href={item.href} target="_blank" rel="noreferrer" className={className}>
      {inner}
    </a>
  ) : (
    <div className={className}>{inner}</div>
  );
}

export function OfferGrid() {
  return (
    <section className="py-20">
      <h2 className="text-2xl font-semibold tracking-tight text-ink">بقدملك ايه؟</h2>
      <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-6">
        {OFFER.map((item, i) => (
          <Reveal
            key={item.title}
            as="li"
            delay={i * 60}
            className={cn(
              "h-full",
              item.span === 2 && "md:col-span-2",
              item.span === 4 && "md:col-span-4",
              item.span === 6 && "md:col-span-6",
            )}
          >
            <OfferCard item={item} />
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
