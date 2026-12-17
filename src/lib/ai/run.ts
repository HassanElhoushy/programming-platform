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
  essayText,
  gradesCover,
  parseGradeResponse,
  scrubSecret,
  type GradeTrack,
  type GradedExample,
  type ProposedGrade,
} from "@/lib/ai/essay-grade";
import {
  gradeAttemptEssays,
  partitionEssays,
  type ModelGradeFailure,
  type ModelGradeSuccess,
} from "@/lib/ai/grade-batch";

type Admin = ReturnType<typeof createAdminClient>;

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

export interface PrepareError {
  error: string;
  reason?: ChatFailureReason;
  saved?: AiSuggestionView[];
}

const MIGRATION =
  "تحديث قاعدة البيانات لسه ما اتطبّقش. شغّل ملف SQL رقم ٣٦ بعد الملفات ٣٢ إلى ٣٥، والتصحيح اليدوي شغال لحد ما تعمله.";

function failure(reason: ChatFailureReason, status: number | null = null): {
  error: string;
  reason: ChatFailureReason;
} {
  return { error: gradingFailureMessage({ reason, status }), reason };
}

/**
 * سؤال واحد في النداء. حد الإخراج هو GRADING_MAX_TOKENS لأن
 * التفكير بيتخصم منه، والمهلة مشتركة مع باقي أسئلة المحاولة.
 */
async function markEssays(
  config: ChatConfig,
  messages: ChatMessage[],
  questions: { questionId: string; maxPoints: number }[],
  deadline: number,
): Promise<ModelGradeSuccess | ModelGradeFailure> {
  const ids = questions.map((question) => question.questionId);
  let modelUsed = config.model;
  const startedAt = Date.now();
  let deadlineExhausted = false;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const timeoutMs = nextGradingTimeoutMs(deadline);
    if (timeoutMs === null) {
      deadlineExhausted = true;
      break;
    }
    const chat = await postChatCompletion(config, messages, {
      timeoutMs,
      fallbackModel: GEMINI_GRADING_FALLBACK_MODEL,
    });
    if (!chat.ok) return failure(chat.reason, chat.status);
    modelUsed = chat.model;
    const parsed = parseGradeResponse(chat.content, questions);
    const grade = parsed.ok ? parsed.grades.find((item) => item.questionId === ids[0]) : undefined;
    if (parsed.ok && grade && gradesCover(parsed.grades, ids)) {
      return {
        ok: true,
        awardedPoints: grade.awardedPoints,
        feedback: scrubSecret(grade.feedback, config.apiKey).slice(0, 800),
        model: modelUsed,
      };
    }
  }

  if (deadlineExhausted) {
    logGradingFailure({
      model: modelUsed,
      status: null,
      reason: "timeout",
      elapsedMs: Date.now() - startedAt,
    });
    return failure("timeout");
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

function toViews(grades: ProposedGrade[]): AiSuggestionView[] {
  return grades.map((grade) => ({
    question_id: grade.questionId,
    awarded_points: grade.awardedPoints,
    feedback: grade.feedback,
  }));
}

async function saveSuggestions(
  admin: Admin,
  attemptId: string,
  grades: ProposedGrade[],
  model: string,
): Promise<string | null> {
  if (grades.length === 0) return null;
  const { error } = await admin.from("ai_grade_suggestions").upsert(
    grades.map((grade) => ({
      attempt_id: attemptId,
      question_id: grade.questionId,
      awarded_points: grade.awardedPoints,
      feedback: grade.feedback,
      model,
    })),
    { onConflict: "attempt_id,question_id" },
  );
  if (!error) return null;
  return missingSchema(error) ? MIGRATION : "تعذّر حفظ الاقتراح. إجابة الطالب محفوظة.";
}

async function publishSuggestions(
  admin: Admin,
  attemptId: string,
  grades: ProposedGrade[],
): Promise<string | null> {
  const { error } = await admin.rpc("apply_ai_grades", {
    p_attempt_id: attemptId,
    p_grades: grades.map((grade) => ({
      question_id: grade.questionId,
      awarded_points: grade.awardedPoints,
      feedback: grade.feedback,
    })),
  });
  if (!error) return null;
  return missingSchema(error)
    ? MIGRATION
    : "الاقتراح اتحفظ، بس الدرجة ما اتبعتتش للطالب. جرّب تاني أو اكتبها بنفسك.";
}

/**
 * يجهّز اقتراحًا لمحاولة مسلَّمة. في الوضع auto ينشر الدرجات التي
 * لم تُكتب بعد، ولا يمس درجة لها graded_at.
 * أسئلة النموذج بتتصحح سؤال سؤال. اللي يخلّص يتحفظ حتى لو سؤال
 * تاني فشل، والنشر للطالب يستنى ما يكملوش كلهم.
 *
 * القراءة والحفظ هنا بمفتاح الخدمة، بعد ما الإجراء يتأكد إن المستدعي
 * مدرّس أو مساعد. المساعد ما لوش كتابة على الاقتراحات من جلسته،
 * وapply_ai_grades مش ممنوحة لـ authenticated أصلًا.
 */
export async function prepareAttempt(
  attemptId: string,
  opts: { force: boolean; publish: boolean | "from-setting" },
): Promise<PrepareOk | PrepareError> {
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
  const parts = partitionEssays(essays, opts.force, track);
  const pool =
    parts.needsModel.length > 0
      ? await loadExamples(
          admin,
          track,
          attempt.exam_id as string,
          attemptId,
          parts.needsModel.map((question) => question.questionId),
        )
      : [];
  const deadline = Date.now() + GRADING_CALL_TIMEOUT_MS;

  const settled = await gradeAttemptEssays({
    examId: attempt.exam_id as string,
    track,
    needsModel: parts.needsModel,
    pool,
    ready: parts.ready,
    defaultModel: config.model,
    publishRequested: publish,
    deadline,
    gradeOne: (call, sharedDeadline) =>
      markEssays(
        config,
        call.messages,
        [{ questionId: call.question.questionId, maxPoints: call.question.maxPoints }],
        sharedDeadline,
      ),
    saveOne: (grade) => saveSuggestions(admin, attemptId, [grade], grade.model),
    saveMany: (grades, model) => saveSuggestions(admin, attemptId, grades, model),
    publish: (grades) => publishSuggestions(admin, attemptId, grades),
  });

  if (!settled.ok) {
    return { error: settled.error, reason: settled.reason, saved: toViews(settled.saved) };
  }

  return {
    ok: true,
    published: settled.published,
    mode,
    suggestions: toViews(settled.grades),
    skipped: parts.skipped,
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
