"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  MessageCircle,
  PenLine,
  Play,
  Video,
  type LucideIcon,
} from "lucide-react";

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

/** أقرب كارت لمنتصف الشريط هو اللي جملته ظاهرة تحته. */
function closestIndex(scroller: HTMLElement) {
  const cards = [...scroller.querySelectorAll<HTMLElement>("[data-offer]")];
  const mid = scroller.getBoundingClientRect().left + scroller.clientWidth / 2;
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  cards.forEach((card, index) => {
    const rect = card.getBoundingClientRect();
    const dist = Math.abs(rect.left + rect.width / 2 - mid);
    if (dist < bestDist) {
      bestDist = dist;
      best = index;
    }
  });
  return best;
}

/**
 * المسافة من أول الشريط. اتجاه scrollLeft في RTL مش ثابت بين المتصفحات،
 * فبنقيس الفرق عن القيمة الأولى قبل أي سحب.
 */
function fromStart(scroller: HTMLElement, origin: number) {
  return Math.abs(scroller.scrollLeft - origin);
}

export function OfferStrip() {
  const scroller = useRef<HTMLDivElement>(null);
  const origin = useRef(0);
  const frame = useRef(0);
  const [active, setActive] = useState(0);
  const [moved, setMoved] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  function sync() {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const distance = fromStart(el, origin.current);
    const index = closestIndex(el);
    setActive(index);
    setMoved(distance > 8);
    setAtStart(distance <= 2);
    setAtEnd(max <= 2 || distance >= max - 2 || index === OFFER.length - 1);
  }

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    origin.current = el.scrollLeft;
    sync();
    const onResize = () => sync();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  function onScroll() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(sync);
  }

  function step(dir: 1 | -1) {
    const el = scroller.current;
    if (!el) return;
    const cards = [...el.querySelectorAll<HTMLElement>("[data-offer]")];
    const next = Math.min(cards.length - 1, Math.max(0, closestIndex(el) + dir));
    cards[next]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }

  const item = OFFER[active] ?? OFFER[0];

  return (
    <section className="mt-16" aria-labelledby="offer-heading">
      <div className="flex items-center gap-3">
        <h2 id="offer-heading" className="text-lg font-semibold text-ink">
          بقدملك ايه؟
        </h2>
        <p
          className={cn(
            "flex items-center gap-1 text-xs text-ink-3 transition-opacity duration-200 lg:hidden",
            moved && "opacity-0",
          )}
          aria-hidden={moved}
        >
          اسحب
          <ChevronLeft className="size-3.5" strokeWidth={1.5} />
        </p>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary hidden size-9 shrink-0 p-0 lg:inline-flex"
          aria-label="السابق"
          disabled={atStart}
          onClick={() => step(-1)}
        >
          <ChevronRight className="size-4" strokeWidth={1.5} />
        </button>

        <div
          ref={scroller}
          onScroll={onScroll}
          className="flex min-w-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {OFFER.map((offer, index) => {
            const body = (
              <>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[6px] border-[0.5px] border-line">
                  <offer.icon className="size-4 text-ink-2" strokeWidth={1.5} />
                </span>
                <p className="text-sm font-medium text-ink">{offer.title}</p>
              </>
            );
            const className = cn(
              "card flex h-full w-[calc(100%-3.25rem)] shrink-0 snap-center items-center gap-3 p-4 sm:w-[calc(50%-1.75rem)] lg:w-[calc(33.333%-1.35rem)]",
              index === active && "border-accent",
              offer.href && "card-hover",
            );
            return offer.href ? (
              <a
                key={offer.title}
                data-offer
                href={offer.href}
                target="_blank"
                rel="noreferrer"
                className={className}
              >
                {body}
              </a>
            ) : (
              <div key={offer.title} data-offer className={className}>
                {body}
              </div>
            );
          })}
          <span aria-hidden className="w-[18%] shrink-0 sm:w-[12%] lg:w-[16%]" />
        </div>

        <button
          type="button"
          className="btn btn-secondary hidden size-9 shrink-0 p-0 lg:inline-flex"
          aria-label="التالي"
          disabled={atEnd}
          onClick={() => step(1)}
        >
          <ChevronLeft className="size-4" strokeWidth={1.5} />
        </button>
      </div>

      <p aria-live="polite" className="mt-4 min-h-16 max-w-2xl text-sm leading-relaxed text-ink-2">
        {item.body}
      </p>
    </section>
  );
}
