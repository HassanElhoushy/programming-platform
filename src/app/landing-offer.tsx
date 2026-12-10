import { ArrowLeft, ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { Reveal } from "./landing-reveal";

const OFFER: {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
  span: 2 | 4 | 6;
  dark?: boolean;
  banner?: boolean;
  preview?: "quiz" | "live" | "file" | "video" | "essay";
}[] = [
  {
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات وبنك أسئلة",
    body: "التدريب أسئلة كتاب المدرسة. الامتحان أسئلة بمستوى أعلى، عشان تقيس فهمك. البنك أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
    span: 4,
    preview: "quiz",
  },
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "المدرّس بيشرح الدرس كامل، ويتابع مستواك، ويديك فيدباك على أدائك.",
    span: 2,
    dark: true,
    preview: "live",
  },
  {
    icon: FileText,
    title: "شرح الدرس",
    body: "ملف شرح مفصل لكل درس، على المنصة.",
    span: 2,
    preview: "file",
  },
  {
    icon: Play,
    title: "فيديو الدرس",
    body: "شرح كل درس على قناة اليوتيوب.",
    href: "https://www.youtube.com/@EngHassanElhoushy",
    span: 2,
    preview: "video",
  },
  {
    icon: PenLine,
    title: "تصحيح المقالي",
    body: "المقالي يراجعه المدرّس بنفسه، ويكتب لك ملاحظته على إجابتك.",
    span: 2,
    preview: "essay",
  },
  {
    icon: MessageCircle,
    title: "واتساب",
    body: "بتكلّم المدرّس في أي وقت، وهو بيرد عليك ويفضل متابعك.",
    span: 6,
    banner: true,
  },
];

function Preview({ kind }: { kind: (typeof OFFER)[number]["preview"] }) {
  if (kind === "quiz") {
    return (
      <div aria-hidden className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-500">امتحان الدرس</p>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white">19/20</span>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white">تصحيح فوري</span>
          </div>
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900">السؤال ٢</p>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800">
          <span className="text-emerald-600">✓</span>
          الإجابة الصحيحة
        </span>
      </div>
    );
  }
  if (kind === "live") {
    return (
      <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white ring-1 ring-white/10 backdrop-blur-md">
        <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden />
        بث مباشر وتفاعل أسبوعي
      </span>
    );
  }
  if (kind === "file") {
    return (
      <div aria-hidden className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <span className="inline-flex rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
          Lesson_01.pdf
        </span>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-slate-200" />
          <div className="h-1.5 w-3/5 rounded-full bg-slate-200" />
        </div>
      </div>
    );
  }
  if (kind === "video") {
    return (
      <div aria-hidden className="flex items-center gap-3 rounded-xl bg-slate-900 px-3 py-2.5 text-white">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10">
          <Play className="size-3 fill-current" />
        </span>
        <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full w-1/2 rounded-full bg-white/80" />
        </span>
        <span dir="ltr" className="shrink-0 text-[11px] text-white/70">
          14:20 • HD
        </span>
      </div>
    );
  }
  if (kind === "essay") {
    return (
      <p className="rounded-2xl rounded-ss-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
        <span className="font-medium text-slate-900">ملاحظة المدرّس: </span>
        ممتاز، راجع شرط الـ Loop
      </p>
    );
  }
  return null;
}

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
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-4">
        {icon}
        <div>
          <p className="text-base font-semibold text-ink">{item.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{item.body}</p>
        </div>
      </div>
      <a
        href="https://wa.me/201501584998"
        target="_blank"
        rel="noreferrer"
        className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-slate-800"
      >
        <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
        تواصل مباشر عبر واتساب
        <ArrowLeft className="size-3.5" aria-hidden />
      </a>
    </div>
  ) : (
    <div className="relative z-10 flex h-full flex-col">
      {icon}
      <p className={cn("mt-4 text-base font-semibold", dark ? "text-white" : "text-ink")}>{item.title}</p>
      <p className={cn("mt-2 text-sm leading-relaxed", dark ? "text-white/75" : "text-ink-2")}>{item.body}</p>
      {item.preview ? (
        <div className="mt-auto pt-5">
          <Preview kind={item.preview} />
        </div>
      ) : null}
    </div>
  );
  const className = cn(
    "card relative block h-full overflow-hidden p-5 transition-all duration-200 hover:border-slate-300 hover:shadow-md",
    dark && "border-white/10 bg-slate-900 text-white ring-1 ring-white/10",
  );
  const body = (
    <>
      {dark ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_60%)]"
        />
      ) : null}
      {inner}
    </>
  );
  return item.href ? (
    <a href={item.href} target="_blank" rel="noreferrer" className={className}>
      {body}
    </a>
  ) : (
    <div className={className}>{body}</div>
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
