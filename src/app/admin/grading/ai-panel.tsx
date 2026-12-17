"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { prepareAttemptAction, setAiGradingModeAction } from "@/app/actions/ai-grading";
import { pauseBeforeNextGrade } from "@/lib/ai/batch";
import { cn } from "@/lib/utils";

export function AiGradingPanel({
  mode,
  migrationMissing,
  incomplete,
  attemptIds,
  allowModeSwitch,
}: {
  mode: "auto" | "suggest";
  migrationMissing: boolean;
  incomplete: boolean;
  attemptIds: string[];
  allowModeSwitch: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(mode);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function toggle() {
    const next = current === "auto" ? "suggest" : "auto";
    setPending(true);
    setError(null);
    const result = await setAiGradingModeAction(next);
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setCurrent(next);
  }

  async function runBacklog() {
    setPending(true);
    setError(null);
    let done = 0;
    let failed = 0;
    let skipped = 0;
    let previousRateLimited = false;
    let lastStarted = 0;
    const reasons: string[] = [];
    for (let index = 0; index < attemptIds.length; index += 1) {
      if (index > 0) {
        const pause = pauseBeforeNextGrade(Date.now() - lastStarted, previousRateLimited);
        if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
      }
      setProgress(`${index + 1} من ${attemptIds.length}`);
      lastStarted = Date.now();
      const result = await prepareAttemptAction(attemptIds[index]);
      if ("error" in result) {
        failed += 1;
        previousRateLimited = result.reason === "rate_limit";
        if (result.error && !reasons.includes(result.error)) reasons.push(result.error);
      } else {
        previousRateLimited = false;
        if (result.published || result.suggestions.length > 0) done += 1;
        else skipped += 1;
      }
    }
    setPending(false);
    const parts = [`خلص ${done}`];
    if (failed) parts.push(`فشل ${failed}`);
    if (skipped) parts.push(`اتساب ${skipped}`);
    setProgress(parts.join(" · "));
    setError(
      failed
        ? `${reasons.slice(0, 2).join(" ")} اللي فشل يفضل في القائمة. افتحه أو جرّب الزرار تاني.`.trim()
        : null,
    );
    router.refresh();
  }

  if (incomplete) {
    return (
      <div className="card mb-4 px-4 py-3.5">
        <p className="text-sm font-medium text-ink">موافقة تلقائية على تصحيح المقالي</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          المفتاح موجود، بس ناقص عنوان الخدمة أو اسم الموديل. التصحيح اليدوي شغال زي ما هو.
        </p>
      </div>
    );
  }

  if (migrationMissing) {
    return (
      <div className="card mb-4 px-4 py-3.5">
        <p className="text-sm font-medium text-ink">موافقة تلقائية على تصحيح المقالي</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          المفتاح متظبط، بس تحديث قاعدة البيانات لسه ما اتطبّقش. شغّل ملف SQL رقم ٣٦
          بعد الملفات ٣٢ إلى ٣٥. لحد ما تعمله التصحيح يدوي زي الأول.
        </p>
      </div>
    );
  }

  const auto = current === "auto";

  return (
    <div className="card mb-4 px-4 py-3.5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">موافقة تلقائية على تصحيح المقالي</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">
            {auto
              ? "مفعّلة. التصحيح بيبدأ تلقائي أول ما الطالب يسلّم والدرجة بتتبعت للطالب على طول من غير ما تستنى موافقتك (وتقدر تراجعها وتعدّلها بعدين من القائمة تحت)."
              : "مقفولة. التصحيح بيبدأ تلقائي أول ما الطالب يسلّم، ويستناك تراجع وتوافق قبل ما الدرجة توصل للطالب."}
          </p>
        </div>
        {allowModeSwitch ? (
          <button
            type="button"
            role="switch"
            aria-checked={auto}
            aria-label="موافقة تلقائية على تصحيح المقالي"
            disabled={pending}
            onClick={toggle}
            className={cn(
              "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border-[0.5px] transition-colors duration-150",
              auto ? "border-accent bg-accent" : "border-line bg-page",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-5 rounded-full bg-surface transition-[inset-inline-start] duration-150",
                auto ? "start-5" : "start-0.5",
              )}
            />
          </button>
        ) : (
          <p className="shrink-0 text-xs text-ink-3">المدرّس بس يغيّر الوضع</p>
        )}
      </div>

      {attemptIds.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pending}
            onClick={runBacklog}
          >
            {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.5} /> : null}
            {auto ? "ابعت درجات التسليمات المنتظرة" : "جهّز اللي مستنيك توافق عليه"}
          </button>
          {progress ? <span className="tnum text-xs text-ink-3">{progress}</span> : null}
        </div>
      ) : null}

      {error ? <p className="mt-2 text-xs leading-relaxed text-bad">{error}</p> : null}
    </div>
  );
}
