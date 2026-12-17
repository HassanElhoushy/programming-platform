/**
 * يقارن درجات النموذج بدرجات المدرّس على إجابات متصححة قبل كده.
 * قراءة فقط: لا يكتب في القاعدة ولا يستبدل درجة.
 *
 * لا تشغّله على قاعدة الإنتاج. بيبعت نص الإجابات وتوزيع الدرجات
 * ودرجات المدرّس لمزود الذكاء الاصطناعي.
 *
 *   npx tsx scripts/eval-ai-grading.ts --confirm-not-production
 *   npx tsx scripts/eval-ai-grading.ts --confirm-not-production --limit 20
 *
 * يحتاج في .env.local: NEXT_PUBLIC_SUPABASE_URL و SUPABASE_SECRET_KEY
 * و AI_API_KEY و AI_BASE_URL، وموديل: AI_GRADING_MODEL أو AI_MODEL.
 */

import { readFileSync } from "node:fs";

import {
  postChatCompletion,
  resolveGradingModel,
  resolveGradingReasoningInput,
  resolveReasoningEffort,
  type ChatConfig,
} from "../src/lib/ai/chat";
import {
  buildGradingMessages,
  clampScore,
  essayText,
  parseGradeResponse,
  rankExamples,
  scoreAgreement,
  scrubSecret,
  type GradedExample,
  type GradeTrack,
} from "../src/lib/ai/essay-grade";

const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limitFlag = process.argv.indexOf("--limit");
const limit = Number(limitArg ? limitArg.slice("--limit=".length) : limitFlag >= 0 ? process.argv[limitFlag + 1] : 20);

if (!process.argv.includes("--confirm-not-production")) {
  console.error(
    "متوقف. السكربت بيبعت درجات حقيقية للمزود. " +
      "لا تشغّله و .env.local شايف على الإنتاج. " +
      "لو القاعدة نسخة تانية، أعد التشغيل مع --confirm-not-production",
  );
  process.exit(2);
}

if (!Number.isFinite(limit) || limit < 1) {
  console.error("--limit لازم يكون رقم أكبر من صفر.");
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map((match) => [match[1], match[2].trim().replace(/^"|"$/g, "")]),
);

const base = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY;
const apiKey = env.AI_API_KEY;
const aiBase = env.AI_BASE_URL?.replace(/\/+$/, "");
const model = resolveGradingModel(env.AI_GRADING_MODEL, env.AI_MODEL);

if (!base || !key || !apiKey || !aiBase || !model) {
  console.error("ناقص عنوان سوبابيس أو المفتاح السري أو AI_API_KEY أو AI_BASE_URL أو موديل (AI_GRADING_MODEL أو AI_MODEL).");
  process.exit(1);
}

const host = new URL(base).host;
console.log(`قراءة فقط من ${host}. لن يُكتب شيء.`);
console.log(`الموديل: ${model}`);
console.log(`الحد: ${limit} إجابة`);

const config: ChatConfig = {
  apiKey,
  baseUrl: aiBase,
  model,
  reasoningEffort: resolveReasoningEffort(
    aiBase,
    resolveGradingReasoningInput(env.AI_GRADING_REASONING_EFFORT, env.AI_REASONING_EFFORT),
    model,
  ),
};

interface Row {
  attempt_id: string;
  question_id: string;
  response: unknown;
  awarded_points: number | string;
  feedback: string | null;
  questions: {
    body: string;
    points: number | string;
    exam_id: string;
    question_keys: { model_answer: string | null } | { model_answer: string | null }[] | null;
    exams: {
      lessons: { chapters: { track: string } | { track: string }[] | null } | { chapters: { track: string } | { track: string }[] | null }[] | null;
    } | null;
  };
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function trackOf(row: Row): GradeTrack {
  const lesson = one(row.questions.exams?.lessons ?? null);
  const chapter = one(lesson?.chapters ?? null);
  return chapter?.track === "en" ? "en" : "ar";
}

const select = [
  "attempt_id",
  "question_id",
  "response",
  "awarded_points",
  "feedback",
  "questions!inner(body,points,exam_id,question_keys(model_answer),exams(lessons(chapters(track))))",
].join(",");

const url =
  `${base}/rest/v1/answers?select=${encodeURIComponent(select)}` +
  "&questions.type=eq.essay&graded_at=not.is.null&awarded_points=not.is.null" +
  "&or=(grade_source.is.null,grade_source.eq.manual)" +
  "&order=graded_at.desc&limit=400";

const response = await fetch(url, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
});
if (!response.ok) {
  console.error(`قراءة الإجابات فشلت: HTTP ${response.status}`);
  process.exit(1);
}

const rows = (await response.json()) as Row[];
const graded: (GradedExample & { attemptId: string; track: GradeTrack })[] = [];
for (const row of rows) {
  const text = essayText(row.response);
  if (!text || !row.questions) continue;
  const keys = one(row.questions.question_keys);
  graded.push({
    attemptId: row.attempt_id,
    questionId: row.question_id,
    examId: row.questions.exam_id,
    questionBody: row.questions.body,
    maxPoints: Number(row.questions.points),
    modelAnswer: keys?.model_answer ?? null,
    answerText: text,
    awardedPoints: Number(row.awarded_points),
    feedback: row.feedback ?? "",
    track: trackOf(row),
  });
}

const sample = graded.slice(0, limit);
if (sample.length === 0) {
  console.log("مفيش إجابات مقالية متصححة يدوي وفيها نص.");
  process.exit(0);
}

const pairs: { predicted: number; actual: number }[] = [];
let failed = 0;

const byAttempt = new Map<string, typeof sample>();
for (const row of sample) {
  const list = byAttempt.get(row.attemptId) ?? [];
  list.push(row);
  byAttempt.set(row.attemptId, list);
}

for (const [attemptId, answers] of byAttempt) {
  const track = answers[0].track;
  const pool = graded.filter((row) => row.attemptId !== attemptId && row.track === track);
  const seen = new Set<string>();
  const examples: GradedExample[] = [];
  for (const answer of answers) {
    for (const example of rankExamples(
      { questionId: answer.questionId, examId: answer.examId, body: answer.questionBody },
      pool,
      3,
    )) {
      const id = `${example.questionId}\n${example.answerText}`;
      if (seen.has(id)) continue;
      seen.add(id);
      examples.push(example);
      if (examples.length >= 6) break;
    }
  }

  const chat = await postChatCompletion(
    config,
    buildGradingMessages({
      track,
      questions: answers.map((answer) => ({
        questionId: answer.questionId,
        body: answer.questionBody,
        maxPoints: answer.maxPoints,
        modelAnswer: answer.modelAnswer,
        answerText: answer.answerText,
      })),
      examples,
    }),
    { timeoutMs: 30000 },
  );

  if (!chat.ok) {
    failed += answers.length;
    console.log(`فشل ${attemptId}: ${chat.reason}`);
    continue;
  }

  const parsed = parseGradeResponse(
    scrubSecret(chat.content, apiKey),
    answers.map((answer) => ({ questionId: answer.questionId, maxPoints: answer.maxPoints })),
  );
  if (!parsed.ok) {
    failed += answers.length;
    console.log(`رد غير مفهوم للمحاولة ${attemptId}`);
    continue;
  }

  for (const answer of answers) {
    const grade = parsed.grades.find((item) => item.questionId === answer.questionId);
    if (!grade) {
      failed += 1;
      continue;
    }
    pairs.push({
      predicted: clampScore(grade.awardedPoints, answer.maxPoints),
      actual: answer.awardedPoints,
    });
  }
}

const report = scoreAgreement(pairs);
console.log("");
console.log(`اتقارن: ${report.count}`);
console.log(`فشل أو اتساب: ${failed}`);
console.log(`متوسط الفرق المطلق: ${report.meanAbsoluteDifference.toFixed(3)}`);
console.log(`نسبة التطابق: ${(report.exactMatchRate * 100).toFixed(1)}%`);
console.log(`فرق نص درجة أو أقل: ${(report.withinHalfRate * 100).toFixed(1)}%`);
