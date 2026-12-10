import { ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { Reveal } from "./landing-reveal";

const OFFER: {
  icon: LucideIcon;
  title: string;
  body: string;
  href?: string;
}[] = [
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
    icon: ClipboardCheck,
    title: "تدريبات وامتحانات وبنك أسئلة",
    body: "التدريب أسئلة كتاب المدرسة. الامتحان أسئلة بمستوى أعلى، عشان تقيس فهمك. البنك أسئلة إضافية بمستويات مختلفة، والتصحيح فوري.",
  },
  {
    icon: PenLine,
    title: "تصحيح المقالي",
    body: "المقالي يراجعه المدرّس بنفسه، ويكتب لك ملاحظته على إجابتك.",
  },
  {
    icon: Video,
    title: "حصة لايف أسبوعية",
    body: "المدرّس بيشرح الدرس كامل، ويتابع مستواك، ويديك فيدباك على أدائك.",
  },
  {
    icon: MessageCircle,
    title: "واتساب",
    body: "بتكلّم المدرّس في أي وقت، وهو بيرد عليك ويفضل متابعك.",
  },
];

/** الستة كروت ثابتين. فيديو الدرس هو الوحيد اللي يفتح القناة. */
export function OfferGrid() {
  return (
    <section className="mt-16">
      <h2 className="text-lg font-semibold text-ink">بقدملك ايه؟</h2>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {OFFER.map((item, i) => {
          const body = (
            <>
              <span className="flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-line">
                <item.icon className="size-4 text-ink-2" strokeWidth={1.5} />
              </span>
              <p className="mt-4 text-sm font-medium text-ink">{item.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-2">{item.body}</p>
            </>
          );
          return (
            <Reveal key={item.title} as="li" delay={i * 70} className="h-full">
              {item.href ? (
                <a href={item.href} target="_blank" rel="noreferrer" className="card card-hover block h-full p-5">
                  {body}
                </a>
              ) : (
                <div className="card card-hover h-full p-5">{body}</div>
              )}
            </Reveal>
          );
        })}
      </ul>
    </section>
  );
}
