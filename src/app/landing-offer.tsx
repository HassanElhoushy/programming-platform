import { ClipboardCheck, FileText, MessageCircle, PenLine, Play, Video, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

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

function OfferCards({ copy }: { copy?: boolean }) {
  return (
    <div className="flex gap-2 pe-2" aria-hidden={copy || undefined} data-offer-copy={copy ? "" : undefined}>
      {OFFER.map((offer) => {
        const body = (
          <>
            <span className="flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-line">
              <offer.icon className="size-4 text-ink-2" strokeWidth={1.5} />
            </span>
            <p className="mt-4 text-sm font-medium text-ink">{offer.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">{offer.body}</p>
          </>
        );
        const className = "card flex w-[min(20rem,78vw)] shrink-0 flex-col p-5";
        return offer.href ? (
          <a
            key={offer.title}
            href={offer.href}
            target="_blank"
            rel="noreferrer"
            tabIndex={copy ? -1 : undefined}
            dir="rtl"
            className={cn(className, "card-hover")}
          >
            {body}
          </a>
        ) : (
          <div key={offer.title} dir="rtl" className={className}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** شريط بعرض الصفحة. الكروت تتكرر عشان الحركة تفضل من غير قفزة، وتقف لما الماوس عليها. */
export function OfferStrip() {
  return (
    <section className="mt-16" aria-labelledby="offer-heading">
      <h2 id="offer-heading" className="text-lg font-semibold text-ink">
        بقدملك ايه؟
      </h2>
      <div className="offer-window mt-4" dir="ltr">
        <div className="offer-marquee flex w-max items-stretch">
          <OfferCards />
          <OfferCards copy />
        </div>
      </div>
    </section>
  );
}
