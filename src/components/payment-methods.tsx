"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import { PAYMENT_METHODS } from "@/app/offer-config";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/**
 * طريقتا دفع الباقة. الرقم بيتنسخ زي ما هو، من غير مسافات، عشان
 * الطالب يلصقه في إنستاباي أو فودافون كاش من غير ما يغلط في رقم.
 */
export function PaymentMethods({
  locale,
  className,
}: {
  locale: "ar" | "en";
  className?: string;
}) {
  const en = locale === "en";

  return (
    <div className={cn("@container w-full", className)}>
      <ul className="grid w-full grid-cols-1 gap-2 @md:grid-cols-2">
        {PAYMENT_METHODS.map((method) => {
          const label = en ? method.labelEn : method.labelAr;
          const name = en ? method.accountNameEn : method.accountName;
          const role = method.preferred
            ? en
              ? "Preferred"
              : "مفضّلة"
            : en
              ? "Alternative"
              : "بديل";

          return (
            <li
              key={method.id}
              className="rounded-[10px] border-[0.5px] border-line bg-page px-3 py-2.5 text-start"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-ink">{label}</p>
                <Badge tone={method.preferred ? "accent" : "muted"}>{role}</Badge>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p dir="ltr" className="tnum select-all text-lg font-semibold tracking-wide text-ink">
                  {method.number}
                </p>
                <CopyNumber
                  value={method.number}
                  idle={en ? "Copy" : "نسخ"}
                  done={en ? "Copied" : "اتنسخ"}
                  label={en ? `Copy the ${label} number` : `نسخ رقم ${label}`}
                />
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
                {en ? "Account name" : "اسم الحساب"}
                <span className="px-1 text-ink-3" aria-hidden>
                  ·
                </span>
                <span dir="auto" className="break-words">
                  {name}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CopyNumber({
  value,
  idle,
  done,
  label,
}: {
  value: string;
  idle: string;
  done: string;
  label: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  return (
    <button
      type="button"
      className="btn btn-ghost shrink-0 px-2 py-1 text-xs"
      aria-label={copied ? done : label}
      onClick={() => {
        const write = navigator.clipboard?.writeText(value);
        if (!write) return;
        void write.then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {copied ? (
        <Check className="size-3.5" strokeWidth={1.5} />
      ) : (
        <Copy className="size-3.5" strokeWidth={1.5} />
      )}
      {copied ? done : idle}
    </button>
  );
}
