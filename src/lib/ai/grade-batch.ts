import { gradingFailureMessage, nextGradingTimeoutMs, type ChatFailureReason } from "@/lib/ai/chat";
import {
  buildGradingMessages,
  canApplyAiGrade,
  clampScore,
  emptyFeedback,
  rankExamples,
  type GradeTrack,
  type GradedExample,
  type ProposedGrade,
  type QuestionToGrade,
} from "@/lib/ai/essay-grade";

/**
 * سؤال واحد في النداء. أكتر من مثالين بيطوّل التفكير،
 * ونداء واحد لأربع مقالات كان بيتقفل قبل ما الرد يوصل.
 */
export const EXAMPLES_PER_QUESTION = 2;

/** اتنين نداءات مع بعض: أسرع من التسلسل، وبعيد عن سقف الطلبات المجاني. */
export const GRADING_CONCURRENCY = 2;

const SAVE_FAILED = "تعذّر حفظ الاقتراح. إجابة الطالب محفوظة.";

export interface EssayToPartition {
  questionId: string;
  body: string;
  maxPoints: number;
  modelAnswer: string | null;
  answerText: string;
  hasImage: boolean;
  gradedAt: string | null;
  suggestion: { awardedPoints: number; feedback: string } | null;
}

export interface ModelGradeCall {
  question: QuestionToGrade;
  examples: GradedExample[];
  messages: { role: "system" | "user"; content: string }[];
}

export type ModelGradeSuccess = {
  ok: true;
  awardedPoints: number;
  feedback: string;
  model: string;
};

export type ModelGradeFailure = {
  error: string;
  reason?: ChatFailureReason;
};

export interface SavedModelGrade extends ProposedGrade {
  model: string;
}

export type GradeBatchResult =
  | { ok: true; published: boolean; grades: ProposedGrade[]; model: string }
  | { ok: false; error: string; reason?: ChatFailureReason; saved: ProposedGrade[] };

export function partialGradingMessage(baseError: string, remaining: number): string {
  const target = remaining === 1 ? "السؤال الباقي" : "الأسئلة الباقية";
  return `${baseError} الاقتراحات اللي خلصت اتحفظت. جرّب تاني عشان تخلّص ${target}.`;
}

export function partitionEssays(
  essays: EssayToPartition[],
  force: boolean,
  track: GradeTrack,
): {
  skipped: { question_id: string; reason: "image" | "graded" }[];
  ready: ProposedGrade[];
  needsModel: QuestionToGrade[];
} {
  const skipped: { question_id: string; reason: "image" | "graded" }[] = [];
  const ready: ProposedGrade[] = [];
  const needsModel: QuestionToGrade[] = [];

  for (const essay of essays) {
    if (!canApplyAiGrade(essay.gradedAt)) {
      skipped.push({ question_id: essay.questionId, reason: "graded" });
      continue;
    }
    if (!essay.answerText && essay.hasImage) {
      skipped.push({ question_id: essay.questionId, reason: "image" });
      continue;
    }
    if (!essay.answerText) {
      ready.push({
        questionId: essay.questionId,
        awardedPoints: 0,
        feedback: emptyFeedback(track),
      });
      continue;
    }
    if (essay.suggestion && !force) {
      ready.push({
        questionId: essay.questionId,
        awardedPoints: clampScore(essay.suggestion.awardedPoints, essay.maxPoints),
        feedback: essay.suggestion.feedback,
      });
      continue;
    }
    needsModel.push({
      questionId: essay.questionId,
      body: essay.body,
      maxPoints: essay.maxPoints,
      modelAnswer: essay.modelAnswer,
      answerText: essay.answerText,
    });
  }

  return { skipped, ready, needsModel };
}

function planModelCalls(
  examId: string,
  track: GradeTrack,
  questions: QuestionToGrade[],
  pool: GradedExample[],
): ModelGradeCall[] {
  return questions.map((question) => {
    const examples = rankExamples(
      { questionId: question.questionId, examId, body: question.body },
      pool,
      EXAMPLES_PER_QUESTION,
    );
    return {
      question,
      examples,
      messages: buildGradingMessages({ track, questions: [question], examples }),
    };
  });
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Math.min(limit, items.length);

  async function worker() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

type Slot =
  | { ok: true; grade: ProposedGrade; model: string }
  | { ok: false; error: string; reason?: ChatFailureReason };

/**
 * يصحّح كل سؤال في نداء لوحده، باتنين نداءات في الوقت نفسه،
 * وعلى مهلة واحدة للمحاولة كلها. اللي يخلّص يتحفظ فورًا.
 * النشر للطالب يحصل بس لو كل أسئلة النموذج نجحت.
 */
export async function gradeAttemptEssays(input: {
  examId: string;
  track: GradeTrack;
  needsModel: QuestionToGrade[];
  pool: GradedExample[];
  ready: ProposedGrade[];
  defaultModel: string;
  publishRequested: boolean;
  deadline: number;
  now?: () => number;
  gradeOne: (call: ModelGradeCall, deadline: number) => Promise<ModelGradeSuccess | ModelGradeFailure>;
  saveOne: (grade: SavedModelGrade) => Promise<string | null>;
  saveMany: (grades: ProposedGrade[], model: string) => Promise<string | null>;
  publish: (grades: ProposedGrade[]) => Promise<string | null>;
}): Promise<GradeBatchResult> {
  const now = input.now ?? Date.now;
  let readyError: string | null = null;
  if (input.ready.length > 0) {
    try {
      readyError = await input.saveMany(input.ready, input.defaultModel);
    } catch {
      readyError = SAVE_FAILED;
    }
  }

  const calls = planModelCalls(input.examId, input.track, input.needsModel, input.pool);
  const slots = await mapWithConcurrency(calls, GRADING_CONCURRENCY, async (call): Promise<Slot> => {
    if (nextGradingTimeoutMs(input.deadline, now()) === null) {
      return {
        ok: false,
        error: gradingFailureMessage({ reason: "timeout", status: null }),
        reason: "timeout",
      };
    }

    let result: ModelGradeSuccess | ModelGradeFailure;
    try {
      result = await input.gradeOne(call, input.deadline);
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
    if (!("ok" in result)) return { ok: false, error: result.error, reason: result.reason };

    const grade: SavedModelGrade = {
      questionId: call.question.questionId,
      awardedPoints: clampScore(result.awardedPoints, call.question.maxPoints),
      feedback: result.feedback.slice(0, 800),
      model: result.model,
    };
    try {
      const saveError = await input.saveOne(grade);
      if (saveError) return { ok: false, error: saveError };
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
    return {
      ok: true,
      grade: {
        questionId: grade.questionId,
        awardedPoints: grade.awardedPoints,
        feedback: grade.feedback,
      },
      model: grade.model,
    };
  });

  const savedSlots = slots.filter((slot): slot is Extract<Slot, { ok: true }> => slot.ok);
  const failedSlots = slots.filter((slot): slot is Extract<Slot, { ok: false }> => !slot.ok);
  const modelGrades = savedSlots.map((slot) => slot.grade);
  const modelUsed = savedSlots.reduce((model, slot) => slot.model, input.defaultModel);
  const saved = [...(readyError ? [] : input.ready), ...modelGrades];

  if (failedSlots.length > 0) {
    const first = failedSlots[0];
    if (saved.length > 0) {
      return {
        ok: false,
        error: partialGradingMessage(first.error, failedSlots.length),
        reason: first.reason,
        saved,
      };
    }
    return { ok: false, error: first.error, reason: first.reason, saved: [] };
  }

  if (readyError) return { ok: false, error: readyError, saved: modelGrades };

  const grades = [...input.ready, ...modelGrades];
  if (grades.length === 0 || !input.publishRequested) {
    return { ok: true, published: false, grades, model: modelUsed };
  }

  let publishError: string | null;
  try {
    publishError = await input.publish(grades);
  } catch {
    publishError = "الاقتراح اتحفظ، بس الدرجة ما اتبعتتش للطالب. جرّب تاني أو اكتبها بنفسك.";
  }
  if (publishError) return { ok: false, error: publishError, saved: grades };
  return { ok: true, published: true, grades, model: modelUsed };
}
