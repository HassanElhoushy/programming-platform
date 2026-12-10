import { ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { Reveal } from "./landing-reveal";

const OFFER: {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
}[] = [
  {
    icon: Play,
    title: "فيديو الدرس",
    body: "شرح كل درس على قناة اليوتيوب.",
    href: "https://www.youtube.com/@EngHassanElhoushy",
  },
  {
    icon: FileText,
    title: "شرح الدرس",
    body: "ملف شرح مفصل لكل درس، على المنصة.",
  },
  {
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات وبنك أسئلة",
    body: "التدريب أسئلة كتاب المدرسة. الامتحان أسئلة بمستوى أعلى، عشان تقيس فهمك. البنك أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
  },
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "المدرّس بيشرح الدرس كامل، ويتابع مستواك، ويديك فيدباك على أدائك.",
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

function Cell({ item }: { item: (typeof OFFER)[number] }) {
  const inner = (
    <>
      <span className="flex size-10 items-center justify-center rounded-lg bg-slate-100 text-slate-900">
        <item.icon className="size-5" strokeWidth={1.5} />
      </span>
      <p className="mt-5 text-lg font-bold text-slate-900">{item.title}</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
    </>
  );
  return item.href ? (
    <a href={item.href} target="_blank" rel="noreferrer" className="block h-full p-8">
      {inner}
    </a>
  ) : (
    <div className="p-8">{inner}</div>
  );
}

export function OfferGrid() {
  return (
    <section className="relative py-20">
      <div aria-hidden className="absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 bg-white" />
      <div className="relative">
        <h2 className="text-3xl font-bold text-slate-900">بقدملك إيه؟</h2>
        <p className="mt-2 text-slate-500">كل اللي محتاجه عشان تفهم المادة وتقفلها، في مكان واحد.</p>
        <ul className="mt-10 grid grid-cols-1 rounded-none border-0 md:grid-cols-3">
          {OFFER.map((item, i) => (
            <Reveal
              key={item.title}
              as="li"
              delay={i * 40}
              className={cn(
                "border-b border-slate-200 bg-white transition-colors duration-200 last:border-b-0 hover:bg-slate-50/80",
                "md:border-e md:[&:nth-child(3n)]:border-e-0 md:[&:nth-child(n+4)]:border-b-0",
              )}
            >
              <Cell item={item} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
