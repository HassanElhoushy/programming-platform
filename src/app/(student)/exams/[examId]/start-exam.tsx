"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, PlayCircle } from "lucide-react";

import { startExamAction } from "@/app/actions/exam";
import { extraAttemptsLeftLabel, kindDefinite, type UiLocale } from "@/lib/format";
import type { ExamKind } from "@/lib/types";

/**
 * البدء بخطوتين عمداً.
 *
 * المحاولة واحدة لا تتكرر، وقد حدث فعلاً أن فتحت طالبة عنصراً لتتصفحه ثم
 * خرجت، فبقيت محاولتها مفتوحة تمنع تعديل الأسئلة ولا تستطيع هي البدء من
 * جديد. الشارة على الكارت وحدها لا تمنع ذلك — من يفتح ليتصفح لا يقرأ
 * الشارات. فالخطوة الثانية هي التي تجعل البدء فعلاً واعياً.
 *
 * النص يشتد على الامتحان ويلين على التدريب، لأن الكلفة مختلفة فعلاً.
 */
export function StartExamButton({
  examId,
  kind,
  durationMinutes,
  locale = "ar",
  extraLeft = null,
}: {
  examId: string;
  kind: ExamKind;
  durationMinutes: number | null;
  locale?: UiLocale;
  /** null يعني الحد لسه مش معروف، فنسيب نص «محاولة واحدة». */
  extraLeft?: number | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const noun = kindDefinite(kind, locale);
  const en = locale === "en";
  const isExam = kind === "exam";
  const canRetake = extraLeft != null && extraLeft > 0;

  function start() {
    setError(null);
    startTransition(async () => {
      const result = await startExamAction(examId);
      if (result.error) {
        setError(result.error);
        setArmed(false);
        return;
      }
      router.refresh();
    });
  }

  if (!armed) {
    return (
      <div>
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          onClick={() => setArmed(true)}
        >
          <PlayCircle className="size-4" strokeWidth={1.5} />
          {en ? `Start ${noun}` : `ابدأ ${noun}`}
        </button>

        {error ? (
          <p className="badge badge-bad mt-3 w-full justify-start px-3 py-2">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-[6px] border-[0.5px] border-line bg-page px-4 py-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className={isExam ? "mt-0.5 size-5 shrink-0 text-bad" : "mt-0.5 size-5 shrink-0 text-ink-3"}
          strokeWidth={1.5}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">
            {en
              ? isExam
                ? "This is an exam. Read this before you start"
                : `Before you start ${noun}`
              : isExam
                ? "ده امتحان — اقرا ده قبل ما تبدأ"
                : `قبل ما تبدأ ${noun}`}
          </p>

          <ul className="mt-2 flex list-disc flex-col gap-1.5 ps-4 text-sm leading-relaxed text-ink-2">
            {canRetake ? (
              <li>
                <span className="font-medium text-ink">
                  {extraAttemptsLeftLabel(extraLeft ?? 0, locale)}.
                </span>{" "}
                {en
                  ? "After you submit, you can retake until those run out. The new score replaces the old one."
                  : "بعد التسليم تقدر تعيد لحد ما يخلصوا. الدرجة الجديدة بتحل محل القديمة."}
              </li>
            ) : (
              <li>
                <span className="font-medium text-ink">
                  {en ? "You only get one attempt." : "عندك محاولة واحدة بس."}
                </span>{" "}
                {en ? "The moment you press start, you have started." : "أول ما تدوس ابدأ، تكون بدأت فعلاً."}
              </li>
            )}
            <li>
              {canRetake
                ? en
                  ? "If you close the page or the connection drops, you come back and continue this attempt. A new one starts only after you submit and retake."
                  : "لو قفلت الصفحة أو النت قطع، هترجع تكمّل المحاولة دي. محاولة جديدة بتبدأ لما تسلّم وتعيد."
                : en
                  ? "If you close the page or the connection drops, you come back and continue from the same place with your answers, but you cannot start over."
                  : "لو قفلت الصفحة أو النت قطع، هترجع تكمّل من نفس المكان بإجاباتك — بس مش هتقدر تبدأ من الأول."}
            </li>
            {durationMinutes ? (
              <li>
                {en
                  ? `The time (${durationMinutes} min) starts now and does not stop if you leave.`
                  : `الوقت (${durationMinutes} دقيقة) بيبدأ من دلوقتي ومش بيقف لو خرجت.`}
              </li>
            ) : null}
            {isExam && !canRetake ? (
              <li>
                {en
                  ? "If something really goes wrong, only your teacher can open it for you again."
                  : "لو حصلت مشكلة حقيقية، المدرّس وحده اللي يقدر يفتحه لك من جديد."}
              </li>
            ) : null}
          </ul>

          {error ? (
            <p className="badge badge-bad mt-3 w-full justify-start px-3 py-2">{error}</p>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={start}
              disabled={pending}
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <PlayCircle className="size-4" strokeWidth={1.5} />
              )}
              {pending
                ? en
                  ? "Opening…"
                  : "جارٍ الفتح…"
                : en
                  ? `Yes, start ${noun}`
                  : `أيوه، ابدأ ${noun}`}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setArmed(false)}
              disabled={pending}
            >
              {en ? "Not now" : "مش دلوقتي"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
