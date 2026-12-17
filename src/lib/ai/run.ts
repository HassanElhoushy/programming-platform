import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { readAiConfig } from "@/lib/ai/config";
import {
  GEMINI_GRADING_FALLBACK_MODEL,
  GRADING_CALL_TIMEOUT_MS,
  gradingFailureMessage,
  logGradingFailure,
  nextGradingTimeoutMs,
  postChatCompletion,
  type ChatConfig,
  type ChatFailureReason,
  type ChatMessage,
} from "@/lib/ai/chat";
import {
  buildGradingMessages,
  canApplyAiGrade,
  clampScore,
  emptyFeedback,
  essayText,
  gradesCover,
  parseGradeResponse,
  rankExamples,
  scrubSecret,
  type GradeTrack,
  type GradedExample,
  type ProposedGrade,
  type QuestionToGrade,
} from "@/lib/ai/essay-grade";

type Admin = ReturnType<typeof createAdminClient>;

const MODEL_TIMEOUT_MS = GRADING_CALL_TIMEOUT_MS;

/** أمثلة المعايرة في الطلب الواحد. نفس السؤال أولًا، والزيادة بتطوّل التفكير. */
const PROMPT_EXAMPLE_CAP = 4;

export interface AiSuggestionView {
  question_id: string;
  awarded_points: number;
  feedback: string;
}

export interface PrepareOk {
  ok: true;
  published: boolean;
  mode: "auto" | "suggest";
  suggestions: AiSuggestionView[];
  skipped: { question_id: string; reason: "image" | "graded" }[];
}

const MIGRATION =
  "تحديث قاعدة البيانات لسه ما اتطبّقش. شغّل ملف SQL رقم ٣٦ بعد الملفات ٣٢ إلى ٣٥، والتصحيح اليدوي شغال لحد ما تعمله.";

function failure(reason: ChatFailureReason, status: number | null = null): {
  error: string;
  reason: ChatFailureReason;
} {
  return { error: gradingFailureMessage({ reason, status }), reason };
}

async function markEssays(
  config: ChatConfig,
  messages: ChatMessage[],
  questions: { questionId: string; maxPoints: number }[],
): Promise<{ ok: true; content: string; model: string } | { error: string; reason: ChatFailureReason }> {
  const ids = questions.map((question) => question.questionId);
  let modelUsed = config.model;
  const startedAt = Date.now();
  const deadline = startedAt + MODEL_TIMEOUT_MS;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const timeoutMs = nextGradingTimeoutMs(deadline);
    if (timeoutMs === null) break;
    const chat = await postChatCompletion(config, messages, {
      timeoutMs,
      fallbackModel: GEMINI_GRADING_FALLBACK_MODEL,
    });
    if (!chat.ok) return failure(chat.reason, chat.status);
    modelUsed = chat.model;
    const parsed = parseGradeResponse(chat.content, questions);
    if (parsed.ok && gradesCover(parsed.grades, ids)) {
      return { ok: true, content: chat.content, model: modelUsed };
    }
  }

  logGradingFailure({
    model: modelUsed,
    status: 200,
    reason: "invalid_json",
    elapsedMs: Date.now() - startedAt,
  });
  return failure("invalid_json");
}

function missingSchema(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const message = error.message ?? "";
  return (
    code === "PGRST204" ||
    code === "PGRST205" ||
    code === "PGRST202" ||
    code === "42P01" ||
    code === "42703" ||
    code === "42883" ||
    /ai_grading_mode|ai_grade_suggestions|grade_source|apply_ai_grades/i.test(message)
  );
}

export async function readGradingMode(admin: Admin): Promise<"auto" | "suggest" | "unavailable"> {
  const { data, error } = await admin
    .from("platform_settings")
    .select("ai_grading_mode")
    .eq("id", true)
    .maybeSingle();
  if (missingSchema(error)) return "unavailable";
  // تعذّر قراءة الوضع: لا ننشر، حتى لا نتجاوز اختيار «اقتراح فقط».
  if (error) return "suggest";
  return data?.ai_grading_mode === "suggest" ? "suggest" : "auto";
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

async function loadTrack(admin: Admin, examId: string): Promise<GradeTrack> {
  const { data } = await admin
    .from("exams")
    .select("lessons(chapters(track))")
    .eq("id", examId)
    .maybeSingle();
  const lesson = one(
    data?.lessons as unknown as { chapters: { track: string } | { track: string }[] | null } | null,
  );
  const chapter = one(lesson?.chapters ?? null);
  return chapter?.track === "en" ? "en" : "ar";
}

interface RawExampleRow {
  attempt_id: string;
  question_id: string;
  response: unknown;
  awarded_points: number | string | null;
  feedback: string | null;
  questions:
    | {
        id: string;
        body: string;
        points: number | string;
        exam_id: string;
        question_keys: { model_answer: string | null } | { model_answer: string | null }[] | null;
      }
    | {
        id: string;
        body: string;
        points: number | string;
        exam_id: string;
        question_keys: { model_answer: string | null } | { model_answer: string | null }[] | null;
      }[]
    | null;
}

function toGradedExample(row: RawExampleRow, examIds: Set<string>): GradedExample | null {
  const question = one(row.questions);
  if (!question || !examIds.has(question.exam_id)) return null;
  const text = essayText(row.response);
  if (!text) return null;
  const keys = one(question.question_keys);
  return {
    questionId: question.id,
    examId: question.exam_id,
    questionBody: question.body,
    maxPoints: Number(question.points),
    modelAnswer: keys?.model_answer ?? null,
    answerText: text,
    awardedPoints: Number(row.awarded_points),
    feedback: row.feedback ?? "",
  };
}

function exampleQuery(admin: Admin) {
  return admin
    .from("answers")
    .select(
      "attempt_id, question_id, response, awarded_points, feedback, graded_at, grade_source, questions!inner(id, body, points, type, exam_id, question_keys(model_answer))",
    )
    .eq("questions.type", "essay")
    .or("grade_source.is.null,grade_source.eq.manual")
    .not("graded_at", "is", null)
    .not("awarded_points", "is", null);
}

async function loadExamples(
  admin: Admin,
  track: GradeTrack,
  examId: string,
  excludeAttemptId: string,
  questionIds: string[],
): Promise<GradedExample[]> {
  const { data: exams } = await admin
    .from("exams")
    .select("id, lessons!inner(chapters!inner(track))")
    .eq("lessons.chapters.track", track);
  const examIds = new Set<string>([examId]);
  for (const row of exams ?? []) {
    const lesson = one(
      row.lessons as unknown as { chapters: { track?: string } | { track?: string }[] | null } | null,
    );
    const chapter = one(lesson?.chapters ?? null);
    if (chapter?.track === track) examIds.add(row.id as string);
  }

  /*
   * نفس السؤال الأول، حتى لو درجاته أقدم من آخر تسليمات المسار.
   * الباقي عينة حديثة من المسار نفسه، مش ٢٥٠ مقال من الاتنين.
   */
  const recent = exampleQuery(admin)
    .in("questions.exam_id", [...examIds])
    .neq("attempt_id", excludeAttemptId)
    .order("graded_at", { ascending: false })
    .limit(60);
  const same =
    questionIds.length > 0
      ? exampleQuery(admin)
          .in("question_id", questionIds)
          .neq("attempt_id", excludeAttemptId)
          .order("graded_at", { ascending: false })
          .limit(16)
      : Promise.resolve({ data: [] as RawExampleRow[], error: null });

  const [sameRes, recentRes] = await Promise.all([same, recent]);
  if (sameRes.error && recentRes.error) return [];

  const seen = new Set<string>();
  const examples: GradedExample[] = [];
  for (const row of [...(sameRes.data ?? []), ...(recentRes.data ?? [])] as RawExampleRow[]) {
    const key = `${row.attempt_id}:${row.question_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const example = toGradedExample(row, examIds);
    if (example) examples.push(example);
  }
  return examples;
}

interface EssayRow {
  questionId: string;
  body: string;
  maxPoints: number;
  modelAnswer: string | null;
  answerText: string;
  hasImage: boolean;
  gradedAt: string | null;
  suggestion: { awardedPoints: number; feedback: string } | null;
}

async function loadEssays(admin: Admin, attemptId: string, examId: string): Promise<EssayRow[] | null> {
  const { data: questions, error } = await admin
    .from("questions")
    .select("id, body, points")
    .eq("exam_id", examId)
    .eq("type", "essay")
    .order("position", { ascending: true });
  if (error || !questions) return null;
  if (questions.length === 0) return [];

  const ids = questions.map((question) => question.id as string);
  const [{ data: keys }, { data: answers }, { data: suggestions, error: suggestionError }] =
    await Promise.all([
      admin.from("question_keys").select("question_id, model_answer").in("question_id", ids),
      admin
        .from("answers")
        .select("question_id, response, image_path, graded_at")
        .eq("attempt_id", attemptId),
      admin
        .from("ai_grade_suggestions")
        .select("question_id, awarded_points, feedback")
        .eq("attempt_id", attemptId),
    ]);

  if (suggestionError && missingSchema(suggestionError)) return null;

  const keyById = new Map((keys ?? []).map((row) => [row.question_id as string, row.model_answer as string | null]));
  const answerById = new Map((answers ?? []).map((row) => [row.question_id as string, row]));
  const suggestionById = new Map(
    (suggestions ?? []).map((row) => [
      row.question_id as string,
      { awardedPoints: Number(row.awarded_points), feedback: (row.feedback as string) ?? "" },
    ]),
  );

  return questions.map((question) => {
    const id = question.id as string;
    const answer = answerById.get(id);
    return {
      questionId: id,
      body: question.body as string,
      maxPoints: Number(question.points),
      modelAnswer: keyById.get(id) ?? null,
      answerText: essayText(answer?.response),
      hasImage: Boolean(answer?.image_path),
      gradedAt: (answer?.graded_at as string | null) ?? null,
      suggestion: suggestionById.get(id) ?? null,
    };
  });
}

/**
 * يجهّز اقتراحًا لمحاولة مسلَّمة. في الوضع auto ينشر الدرجات التي
 * لم تُكتب بعد، ولا يمس درجة لها graded_at.
 */
export async function prepareAttempt(
  attemptId: string,
  opts: { force: boolean; publish: boolean | "from-setting" },
): Promise<PrepareOk | { error: string; reason?: ChatFailureReason }> {
  const config = readAiConfig();
  if (!config) return { error: "الذكاء الاصطناعي مش متظبط على السيرفر." };

  const admin = createAdminClient();
  const mode = await readGradingMode(admin);
  if (mode === "unavailable") return { error: MIGRATION };

  const publish = opts.publish === "from-setting" ? mode === "auto" : opts.publish;
  const { data: attempt, error: attemptError } = await admin
    .from("exam_attempts")
    .select("id, exam_id, status, voided_at")
    .eq("id", attemptId)
    .maybeSingle();

  if (attemptError || !attempt) return { error: "مش لاقيين التسليم ده." };
  if (attempt.voided_at || attempt.status === "in_progress") {
    return { error: "التسليم ده لسه ما اتسلّمش." };
  }

  const essays = await loadEssays(admin, attemptId, attempt.exam_id as string);
  if (!essays) return { error: MIGRATION };
  const track = await loadTrack(admin, attempt.exam_id as string);

  const skipped: PrepareOk["skipped"] = [];
  const ready: ProposedGrade[] = [];
  const needsModel: EssayRow[] = [];
  let gradedBy = config.model;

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
    if (essay.suggestion && !opts.force) {
      ready.push({
        questionId: essay.questionId,
        awardedPoints: clampScore(essay.suggestion.awardedPoints, essay.maxPoints),
        feedback: essay.suggestion.feedback,
      });
      continue;
    }
    needsModel.push(essay);
  }

  if (needsModel.length > 0) {
    const pool = await loadExamples(
      admin,
      track,
      attempt.exam_id as string,
      attemptId,
      needsModel.map((essay) => essay.questionId),
    );
    const seenExamples = new Set<string>();
    const examples: GradedExample[] = [];
    for (const essay of needsModel) {
      const ranked = rankExamples(
        { questionId: essay.questionId, examId: attempt.exam_id as string, body: essay.body },
        pool,
        3,
      );
      for (const example of ranked) {
        const key = `${example.questionId}\n${example.awardedPoints}\n${example.answerText}`;
        if (seenExamples.has(key)) continue;
        seenExamples.add(key);
        examples.push(example);
        if (examples.length >= PROMPT_EXAMPLE_CAP) break;
      }
      if (examples.length >= PROMPT_EXAMPLE_CAP) break;
    }
    const questions: QuestionToGrade[] = needsModel.map((essay) => ({
      questionId: essay.questionId,
      body: essay.body,
      maxPoints: essay.maxPoints,
      modelAnswer: essay.modelAnswer,
      answerText: essay.answerText,
    }));
    const chat = await markEssays(
      config,
      buildGradingMessages({ track, questions, examples }),
      questions.map((question) => ({ questionId: question.questionId, maxPoints: question.maxPoints })),
    );
    if (!("ok" in chat)) return chat;
    gradedBy = chat.model;

    const parsed = parseGradeResponse(
      chat.content,
      questions.map((question) => ({ questionId: question.questionId, maxPoints: question.maxPoints })),
    );
    if (!parsed.ok) return failure("invalid_json");

    const byId = new Map(needsModel.map((essay) => [essay.questionId, essay]));
    for (const grade of parsed.grades) {
      const essay = byId.get(grade.questionId);
      if (!essay) continue;
      ready.push({
        questionId: grade.questionId,
        awardedPoints: clampScore(grade.awardedPoints, essay.maxPoints),
        feedback: scrubSecret(grade.feedback, config.apiKey).slice(0, 800),
      });
    }
  }

  if (ready.length === 0) {
    return { ok: true, published: false, mode, suggestions: [], skipped };
  }

  const rows = ready.map((grade) => ({
    attempt_id: attemptId,
    question_id: grade.questionId,
    awarded_points: grade.awardedPoints,
    feedback: grade.feedback,
    model: gradedBy,
  }));
  const { error: saveError } = await admin
    .from("ai_grade_suggestions")
    .upsert(rows, { onConflict: "attempt_id,question_id" });
  if (saveError) {
    return { error: missingSchema(saveError) ? MIGRATION : "تعذّر حفظ الاقتراح. إجابة الطالب محفوظة." };
  }

  let published = false;
  if (publish) {
    const { error: publishError } = await admin.rpc("apply_ai_grades", {
      p_attempt_id: attemptId,
      p_grades: ready.map((grade) => ({
        question_id: grade.questionId,
        awarded_points: grade.awardedPoints,
        feedback: grade.feedback,
      })),
    });
    if (publishError) {
      return {
        error: missingSchema(publishError)
          ? MIGRATION
          : "الاقتراح اتحفظ، بس الدرجة ما اتبعتتش للطالب. جرّب تاني أو اكتبها بنفسك.",
      };
    }
    published = true;
  }

  return {
    ok: true,
    published,
    mode,
    suggestions: ready.map((grade) => ({
      question_id: grade.questionId,
      awarded_points: grade.awardedPoints,
      feedback: grade.feedback,
    })),
    skipped,
  };
}

/**
 * بعد تسليم الطالب. لا يقرأ الكوكيز حتى يقدر يكمل بعد إرسال الرد.
 * التصحيح يبدأ دائمًا. الوضع auto ينشر الدرجة، والوضع suggest يحفظها
 * لحد موافقة المدرّس. الفشل يترك الإجابة في طابور التصحيح اليدوي.
 */
export async function autoGradeSubmittedAttempt(attemptId: string, studentId: string): Promise<void> {
  if (!readAiConfig()) return;

  const admin = createAdminClient();
  const { data: attempt, error } = await admin
    .from("exam_attempts")
    .select("id, student_id, status, voided_at")
    .eq("id", attemptId)
    .maybeSingle();
  if (error || !attempt) return;
  if (attempt.student_id !== studentId) return;
  if (attempt.voided_at || attempt.status === "in_progress") return;

  const result = await prepareAttempt(attemptId, { force: false, publish: "from-setting" });
  if ("error" in result) {
    console.error("ai-grade", attemptId, result.reason ?? "failed");
  }
}
