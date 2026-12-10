import { ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { Reveal } from "./landing-reveal";

const OFFER: {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
  span?: 2;
  dark?: boolean;
  preview?: boolean;
}[] = [
  {
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات وبنك أسئلة",
    body: "التدريب أسئلة كتاب المدرسة. الامتحان أسئلة بمستوى أعلى، عشان تقيس فهمك. البنك أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
    span: 2,
    preview: true,
  },
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "المدرّس بيشرح الدرس كامل، ويتابع مستواك، ويديك فيدباك على أدائك.",
    dark: true,
  },
  {
    icon: FileText,
    title: "شرح الدرس",
    body: "ملف شرح مفصل لكل درس، على المنصة.",
  },
  {
    icon: Play,
    title: "فيديو الدرس",
    body: "شرح كل درس على قناة اليوتيوب.",
    href: "https://www.youtube.com/@EngHassanElhoushy",
  },
  {
    icon: PenLine,
    title: "تصحيح المقالي",
    body: "المقالي يراجعه المدرّس بنفسه، ويكتب لك ملاحظته على إجابتك.",
  },
  {
    icon: MessageCircle,
    title: "واتساب",
    body: "بتكلّم المدرّس في أي وقت، وهو بيرد عليك ويفضل متابعك.",
  },
];

function OfferCard({
  item,
}: {
  item: (typeof OFFER)[number];
}) {
  const dark = item.dark;
  const inner = (
    <>
      <span
        className={cn(
          "flex size-10 items-center justify-center rounded-xl",
          dark ? "bg-white/10 text-blue-400" : "bg-blue-50 text-blue-600",
        )}
      >
        <item.icon className="size-4" strokeWidth={1.5} />
      </span>
      <p className={cn("mt-4 text-base font-semibold", dark ? "text-white" : "text-ink")}>{item.title}</p>
      <p className={cn("mt-2 text-sm leading-relaxed", dark ? "text-white/75" : "text-ink-2")}>{item.body}</p>
      {item.preview ? (
        <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">امتحان الدرس</p>
            <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-medium text-white">تصحيح فوري</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white">
            <div className="h-full w-2/3 rounded-full bg-blue-600" />
          </div>
        </div>
      ) : null}
    </>
  );
  const className = cn(
    "card block h-full p-5 transition hover:shadow-md",
    item.span === 2 && "md:col-span-2",
    dark
      ? "border-white/10 bg-[#16212c] text-white hover:border-blue-400/40"
      : "hover:border-blue-200",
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
      <ul className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {OFFER.map((item, i) => (
          <Reveal key={item.title} as="li" delay={i * 60} className={item.span === 2 ? "h-full md:col-span-2" : "h-full"}>
            <OfferCard item={item} />
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
