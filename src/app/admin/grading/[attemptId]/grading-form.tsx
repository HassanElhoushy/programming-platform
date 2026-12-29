"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";

import { prepareAttemptAction } from "@/app/actions/ai-grading";
import { gradeAttemptAction } from "@/app/actions/admin-students";
import { Badge } from "@/components/ui/primitives";
import { gradingRetryForcesAll } from "@/lib/ai/retry";
import { formatPoints } from "@/lib/format";
import type { ReviewQuestion } from "@/lib/types";

interface Draft {
  awarded: string;
  feedback: string;
}

interface Suggestion {
  awarded_points: number;
  feedback: string;
}

function answerText(question: ReviewQuestion): string {
  return question.response && "text" in question.response ? question.response.text.trim() : "";
}

export function GradingForm({
  attemptId,
  questions,
  alreadyGraded,
  mode,
  suggestions,
  initialError = null,
}: {
  attemptId: string;
  questions: ReviewQuestion[];
  alreadyGraded: boolean;
  mode: "auto" | "suggest" | null;
  suggestions: Record<string, Suggestion>;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [saved, setSaved] = useState(false);
  const touched = useRef(new Set<string>());
  const [fromAi, setFromAi] = useState<Set<string>>(
    () =>
      new Set(
        questions
          .filter((question) => question.awarded_points === null && suggestions[question.id])
          .map((question) => question.id),
      ),
  );
  const [suggestionIds, setSuggestionIds] = useState<Set<string>>(
    () => new Set(Object.keys(suggestions)),
  );

  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      questions.map((question) => {
        const suggestion = suggestions[question.id];
        if (question.awarded_points !== null) {
          return [
            question.id,
            {
              awarded: String(Number(question.awarded_points)),
              feedback: question.feedback ?? "",
            },
          ];
        }
        if (suggestion) {
          return [
            question.id,
            {
              awarded: String(Number(suggestion.awarded_points)),
              feedback: suggestion.feedback,
            },
          ];
        }
        return [question.id, { awarded: "", feedback: question.feedback ?? "" }];
      }),
    ),
  );

  function applySuggestions(
    items: { question_id: string; awarded_points: number; feedback: string }[],
    replace: boolean,
  ) {
    setSuggestionIds((prev) => {
      const next = new Set(prev);
      for (const item of items) next.add(item.question_id);
      return next;
    });
    setFromAi((prev) => {
      const next = new Set(prev);
      for (const item of items) next.add(item.question_id);
      return next;
    });
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (!replace && touched.current.has(item.question_id)) continue;
        const question = questions.find((candidate) => candidate.id === item.question_id);
        if (question && question.awarded_points !== null && question.grade_source !== "ai") continue;
        next[item.question_id] = {
          awarded: String(Number(item.awarded_points)),
          feedback: item.feedback,
        };
      }
      return next;
    });
  }

  function update(questionId: string, patch: Partial<Draft>) {
    touched.current.add(questionId);
    setSaved(false);
    setDrafts((prev) => ({ ...prev, [questionId]: { ...prev[questionId], ...patch } }));
  }

  function submit() {
    setError(null);

    const missing = questions.find((question) => (drafts[question.id]?.awarded ?? "").trim() === "");
    if (missing) {
      setError("اكتب درجة لكل سؤال مقالي قبل الإرسال.");
      return;
    }

    const outOfRange = questions.find((question) => {
      const value = Number(drafts[question.id].awarded);
      return Number.isNaN(value) || value < 0 || value > Number(question.points);
    });
    if (outOfRange) {
      setError(`الدرجة لازم تكون بين صفر و ${formatPoints(outOfRange.points)} لكل سؤال.`);
      return;
    }

    startTransition(async () => {
      const result = await gradeAttemptAction(
        attemptId,
        questions.map((question) => ({
          question_id: question.id,
          awarded_points: Number(drafts[question.id].awarded),
          feedback: drafts[question.id].feedback,
        })),
      );

      if (result.error) {
        setError(result.error);
        return;
      }

      setSaved(true);
      router.refresh();
    });
  }

  function retryForcesAll(): boolean {
    return gradingRetryForcesAll(
      questions.map((question) => ({
        alreadyGraded: question.awarded_points !== null,
        imageOnly: !answerText(question) && Boolean(question.image_path),
        hasSuggestion: suggestionIds.has(question.id),
      })),
    );
  }

  async function retry(force: boolean) {
    setError(null);
    setPreparing(true);
    const result = await prepareAttemptAction(attemptId, force);
    setPreparing(false);
    if ("error" in result) {
      if (result.saved?.length) applySuggestions(result.saved, false);
      setError(result.error);
      return;
    }
    applySuggestions(result.suggestions, force);
    if (result.published) router.refresh();
  }

  const aiUnreviewed = questions.some((question) => question.grade_source === "ai");
  const hasUngraded = questions.some((question) => question.awarded_points === null);
  const prefilled = questions.some(
    (question) => question.awarded_points === null && fromAi.has(question.id),
  );

  return (
    <>
      <ol className="flex flex-col gap-4">
        {questions.map((question, index) => {
          const text = answerText(question);
          const imageSrc = question.image_path
            ? `/answer-image?attempt=${attemptId}&question=${question.id}`
            : null;

          return (
            <li key={question.id} className="card px-4 py-4 sm:px-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="tnum text-sm font-semibold text-ink">السؤال المقالي {index + 1}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {question.grade_source === "ai" ? (
                    <Badge tone="wait">ذكاء اصطناعي — لسه ما اتراجعش</Badge>
                  ) : fromAi.has(question.id) && question.grade_source !== "manual" ? (
                    <Badge tone="accent">اقتراح — راجع قبل الحفظ</Badge>
                  ) : null}
                  <span className="tnum text-xs text-ink-3">من {formatPoints(question.points)} درجة</span>
                </span>
              </div>

              <p dir="auto" className="mb-4 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {question.body}
              </p>

              <div className="divider pt-4">
                <p className="mb-2 text-xs font-medium text-ink-2">إجابة الطالب</p>

                {text ? (
                  <p dir="auto" className="mb-3 whitespace-pre-wrap rounded-[6px] border-[0.5px] border-line px-3 py-2.5 text-sm leading-relaxed text-ink">
                    {text}
                  </p>
                ) : null}

                {imageSrc ? (
                  <a
                    href={imageSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="mb-1 block overflow-hidden rounded-[6px] border-[0.5px] border-line"
                  >
                    <Image
                      src={imageSrc}
                      alt="صورة إجابة الطالب"
                      width={1200}
                      height={900}
                      unoptimized
                      className="h-auto w-full bg-surface object-contain"
                    />
                  </a>
                ) : null}

                {imageSrc ? <p className="mb-3 text-xs text-ink-3">اضغط على الصورة لتكبيرها</p> : null}

                {!text && !imageSrc ? (
                  <p className="mb-3 text-sm text-ink-3">الطالب ما جاوبش على السؤال ده.</p>
                ) : null}

                {imageSrc && text && mode ? (
                  <p className="mb-3 text-xs leading-relaxed text-ink-3">
                    فيه صورة كمان. الاقتراح على النص بس، اقرأ الصورة قبل الاعتماد.
                  </p>
                ) : null}

                {imageSrc && !text && mode ? (
                  <p className="mb-3 text-xs leading-relaxed text-ink-3">
                    الإجابة صورة. الذكاء الاصطناعي مش بيقرأها، اكتب الدرجة بنفسك.
                  </p>
                ) : null}
              </div>

              {question.model_answer ? (
                <div className="divider pt-4">
                  <p className="mb-1 text-xs font-medium text-accent">الإجابة النموذجية</p>
                  <p dir="auto" className="whitespace-pre-wrap rounded-[6px] border-[0.5px] border-accent-line bg-accent-bg px-3 py-2.5 text-sm leading-relaxed text-ink">
                    {question.model_answer}
                  </p>
                </div>
              ) : null}

              <div className="divider grid gap-3 pt-4 sm:grid-cols-[8rem_1fr]">
                <div>
                  <label className="label" htmlFor={`points-${question.id}`}>
                    الدرجة
                  </label>
                  <input
                    id={`points-${question.id}`}
                    type="number"
                    step="0.5"
                    min={0}
                    max={Number(question.points)}
                    value={drafts[question.id]?.awarded ?? ""}
                    onChange={(event) => update(question.id, { awarded: event.target.value })}
                    className="input tnum"
                  />
                </div>

                <div>
                  <label className="label" htmlFor={`feedback-${question.id}`}>
                    ملاحظات للطالب
                  </label>
                  <textarea
                    id={`feedback-${question.id}`}
                    dir="auto"
                    rows={3}
                    value={drafts[question.id]?.feedback ?? ""}
                    onChange={(event) => update(question.id, { feedback: event.target.value })}
                    className="input resize-y leading-relaxed"
                    placeholder="اختياري"
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="card mt-6 px-4 py-5 sm:px-5">
        {error ? (
          <p className="badge badge-bad mb-3 w-full justify-start px-3 py-2">{error}</p>
        ) : null}

        {saved ? (
          <p className="badge badge-ok mb-3 w-full justify-start px-3 py-2">
            {prefilled
              ? "اتبعتت الدرجة والملاحظات للطالب."
              : aiUnreviewed
                ? "اتعتمد التصحيح ووصل للطالب."
                : "اتحفظ التصحيح ووصل للطالب."}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={submit} disabled={pending || preparing}>
            {pending ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Send className="size-4" strokeWidth={1.5} />
            )}
            {pending
              ? "جارٍ الإرسال…"
              : prefilled
                ? "اعتماد وإرسال للطالب"
                : aiUnreviewed
                  ? "اعتماد التصحيح"
                  : alreadyGraded
                    ? "حفظ التعديلات"
                    : "إرسال التصحيح"}
          </button>

          {mode && hasUngraded ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={pending || preparing}
              aria-busy={preparing}
              onClick={() => retry(retryForcesAll())}
            >
              {preparing ? <Loader2 className="size-4 animate-spin" strokeWidth={1.5} /> : null}
              {preparing
                ? mode === "auto"
                  ? "بيصحّح ويبعت الدرجة…"
                  : "بيجهّز اقتراح الدرجة…"
                : retryForcesAll()
                  ? mode === "auto"
                    ? "صحّح تاني"
                    : "اقترح تاني"
                  : mode === "auto"
                    ? "صحّح وابعت الدرجة"
                    : "اقترح الدرجات"}
            </button>
          ) : null}

          {prefilled ? (
            <Badge tone="accent">الدرجة متعبّية. راجعها وابعتها للطالب</Badge>
          ) : aiUnreviewed ? (
            <Badge tone="wait">الحفظ بيعتمد الدرجة وبيشيلها من قائمة المراجعة</Badge>
          ) : alreadyGraded ? (
            <Badge tone="muted">الامتحان ده اتصحح قبل كده — أي تعديل هنا هيوصل للطالب على طول</Badge>
          ) : null}
        </div>
      </div>
    </>
  );
}
