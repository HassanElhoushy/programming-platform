"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/** معاينة المسارين. الكلام هو نفس معاينة الصفحة، والتبديل يورّي اتجاه كل مسار. */
export function TrackPreview() {
  const [track, setTrack] = useState<"ar" | "en">("ar");
  const arabic = track === "ar";

  return (
    <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <div className="flex gap-2 bg-blue-50/80 p-2" role="tablist" aria-label="المسار">
        <button
          type="button"
          role="tab"
          aria-selected={arabic}
          onClick={() => setTrack("ar")}
          className={cn(
            "flex-1 rounded-xl px-3 py-2.5 text-sm font-medium transition",
            arabic ? "bg-blue-600 text-white" : "text-ink-2 hover:text-ink",
          )}
        >
          مسار عربي (RTL)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!arabic}
          onClick={() => setTrack("en")}
          className={cn(
            "flex-1 rounded-xl px-3 py-2.5 text-sm font-medium transition",
            !arabic ? "bg-blue-600 text-white" : "text-ink-2 hover:text-ink",
          )}
        >
          مسار لغات (LTR)
        </button>
      </div>
      <div className="p-5 sm:p-6" dir={arabic ? "rtl" : "ltr"}>
        <h3 className="text-base font-semibold text-ink">{arabic ? "عربي" : "لغات"}</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          {arabic ? "المنصة بالعربي، ومن اليمين للشمال." : "The whole platform in English, left to right."}
        </p>
        <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3">
          <p className="text-xs text-ink-3">{arabic ? "الفصل الأول · الدرس الثاني" : "Chapter 1 · Lesson 2"}</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">{arabic ? "امتحان الدرس" : "Lesson exam"}</p>
            <span className="badge badge-ok">{arabic ? "تم التصحيح" : "Graded"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
