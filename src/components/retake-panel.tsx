"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw } from "lucide-react";

import { retakeExamAction } from "@/app/actions/retake";
import { beginNavigationProgress } from "@/components/navigation-progress";
import { extraAttemptsLeftLabel, type UiLocale } from "@/lib/format";

/**
 * الإعادة بتتشال الدرجة القديمة. التأكيد هنا عشان الطالب ما يدوسش بالغلط
 * وهو لسه شايف درجته.
 */
export function RetakePanel({
  examId,
  left,
  examOpen,
  locale = "ar",
}: {
  examId: string;
  left: number;
  examOpen: boolean;
  locale?: UiLocale;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const en = locale === "en";
  const remaining = extraAttemptsLeftLabel(left, locale);
  const canRetake = examOpen && left > 0;

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await retakeExamAction(examId);
      if (result.error) {
        setError(result.error);
        return;
      }
      beginNavigationProgress();
      router.push(`/exams/${examId}`);
      router.refresh();
    });
  }

  return (
    <div className="card mb-8 px-4 py-4 sm:px-5">
      <p className="text-sm font-medium text-ink">{remaining}</p>

      {!examOpen && left > 0 ? (
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          {en
            ? "This is closed right now. You can retake when your teacher opens it."
            : "ده مقفول دلوقتي. هتقدر تعيد لما المدرّس يفتحه."}
        </p>
      ) : null}

      {left === 0 ? (
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          {en
            ? "If you need another go, your teacher can void this attempt. That one does not use your retakes."
            : "لو محتاج تحل تاني، المدرّس يقدر يلغي المحاولة دي ويفتحلك واحدة. الإلغاء بتاعه مش بيتخصم من محاولاتك."}
        </p>
      ) : null}

      {canRetake && !open ? (
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={() => setOpen(true)}
        >
          <RotateCcw className="size-4" strokeWidth={1.5} />
          {en ? "Retake" : "أعد المحاولة"}
        </button>
      ) : null}

      {canRetake && open ? (
        <div
          className="mt-3 rounded-[6px] border-[0.5px] border-line bg-page px-4 py-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="retake-title"
        >
          <p id="retake-title" className="text-sm font-medium text-ink">
            {en ? "Retake this?" : "هتعيد المحاولة؟"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">
            {en
              ? "Your old score will be replaced. You start over, and the new score is the one that counts."
              : "درجتك القديمة هتتشال، والدرجة الجديدة هي اللي تتحسب. هتحل من الأول."}
          </p>

          {error ? (
            <p className="badge badge-bad mt-3 w-full justify-start px-3 py-2">{error}</p>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn btn-primary" onClick={confirm} disabled={pending}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <RotateCcw className="size-4" strokeWidth={1.5} />
              )}
              {pending ? (en ? "Opening…" : "جارٍ الفتح…") : en ? "Yes, retake" : "أيوه، أعد المحاولة"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {en ? "Keep this score" : "لأ، سيب الدرجة"}
            </button>
          </div>
        </div>
      ) : null}

      {error && !open ? (
        <p className="badge badge-bad mt-3 w-full justify-start px-3 py-2">{error}</p>
      ) : null}
    </div>
  );
}
