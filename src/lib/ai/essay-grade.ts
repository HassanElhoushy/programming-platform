import { normalizeAr } from "@/lib/format";
import { splitModelAnswer } from "@/lib/model-answer";

/**
 * تجهيز نص التصحيح ومقارنته بدرجات المدرّس.
 * بلا شبكة وبلا مفاتيح: يصلح للاختبار ولفحص الاتفاق.
 */

export type GradeTrack = "ar" | "en";

export interface QuestionToGrade {
  questionId: string;
  body: string;
  maxPoints: number;
  modelAnswer: string | null;
  answerText: string;
}

export interface GradedExample {
  questionId: string;
  examId: string;
  questionBody: string;
  maxPoints: number;
  modelAnswer: string | null;
  answerText: string;
  awardedPoints: number;
  feedback: string;
}

export interface ProposedGrade {
  questionId: string;
  awardedPoints: number;
  feedback: string;
}

const SAME_LIMIT = 4;
const EXAMPLE_LIMIT = 4;

export function clampScore(raw: number, max: number): number {
  if (!Number.isFinite(raw) || !Number.isFinite(max) || max <= 0) return 0;
  const clamped = Math.min(max, Math.max(0, raw));
  const snapped = Math.round(clamped * 2) / 2;
  if (snapped > max) return Math.floor(max * 2) / 2;
  return Math.max(0, snapped);
}

/** درجة مكتوبة قبل كده — يدوية أو آلية — لا تُستبدل. */
export function canApplyAiGrade(gradedAt: string | null | undefined): boolean {
  return gradedAt == null || gradedAt === "";
}

export function essayText(response: unknown): string {
  if (!response || typeof response !== "object") return "";
  const text = (response as { text?: unknown }).text;
  return typeof text === "string" ? text.trim() : "";
}

export function emptyFeedback(track: GradeTrack): string {
  return track === "en" ? "No answer was written." : "الإجابة فاضية.";
}

export function scrubSecret(text: string, secret: string): string {
  const trimmed = text.trim();
  if (!secret) return trimmed;
  return trimmed.split(secret).join("").trim();
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}…`;
}

function tokens(text: string): Set<string> {
  const parts = normalizeAr(text).split(/[^\p{L}\p{N}]+/u);
  return new Set(parts.filter((word) => word.length >= 2));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

/**
 * أمثلة المدرّس: نفس السؤال أولًا، ثم الأقرب في نص السؤال.
 * الامتحان نفسه يتقدّم على غيره عند تساوي التشابه.
 */
export function rankExamples(
  target: { questionId: string; examId: string; body: string },
  pool: GradedExample[],
  limit = EXAMPLE_LIMIT,
): GradedExample[] {
  const usable = pool.filter(
    (example) => example.answerText.trim() !== "" && Number.isFinite(example.awardedPoints),
  );
  const same = usable
    .filter((example) => example.questionId === target.questionId)
    .slice(0, SAME_LIMIT);

  const targetTokens = tokens(target.body);
  const others = usable
    .filter((example) => example.questionId !== target.questionId)
    .map((example) => ({
      example,
      score:
        jaccard(targetTokens, tokens(example.questionBody)) +
        (example.examId === target.examId ? 0.15 : 0),
    }))
    .filter((row) => row.score > 0.05)
    .sort((a, b) => b.score - a.score);

  const picked = [...same];
  for (const row of others) {
    if (picked.length >= limit) break;
    picked.push(row.example);
  }
  return picked.slice(0, limit);
}

/**
 * السؤال المتصحح ياخد التوزيع كامل. أمثلة المدرّس أقصر: الدرجة
 * والملاحظة هما المعايرة، والنص الطويل بيزوّد التفكير من غير ما
 * يغيّر التوزيع. لو المثال خالف التوزيع، التعليمات تتبع التوزيع.
 */
const LIVE_SCHEME = { whole: 2500, answer: 1500, scheme: 1000 };
const EXAMPLE_SCHEME = { whole: 700, answer: 400, scheme: 300 };

function schemeBlock(
  modelAnswer: string | null,
  limits: { whole: number; answer: number; scheme: number },
): string {
  if (!modelAnswer?.trim()) return "No model answer was stored.";
  const { answer, scheme } = splitModelAnswer(modelAnswer);
  if (!scheme) return clip(modelAnswer, limits.whole);
  return `Model answer:\n${clip(answer, limits.answer)}\nMark scheme:\n${clip(scheme, limits.scheme)}`;
}

export function buildGradingMessages(input: {
  track: GradeTrack;
  questions: QuestionToGrade[];
  examples: GradedExample[];
}): { role: "system" | "user"; content: string }[] {
  const language = input.track === "en" ? "English" : "Arabic";

  const system = [
    "You mark short essay answers for an Egyptian grade 11 Programming and AI course.",
    "Award each point in the mark scheme on its own. The idea is enough: do not require the model answer's wording.",
    "Arabic spelling variants that do not change the technical meaning still earn the point (alef forms, ta marbuta and ha, alef maqsura and ya).",
    "A missing or wrong technical point scores zero for that point. Do not award the maximum unless the answer covers the scheme.",
    "If an example and the scheme disagree, follow the scheme. Examples show the teacher's strictness and tone when they agree with the scheme.",
    "Each score is a number from 0 to that question's maximum, in steps of 0.5.",
    "An off-topic answer or one with no relevant points scores 0.",
    "Feedback is one to three short sentences, written to the student, naming what is missing. Do not paste the model answer.",
    `These questions are in ${language}. Write every feedback sentence in ${language} only.`,
    "Arabic feedback stays in Arabic script. English feedback stays in English. Do not mix the two.",
    "If the examples are brief, be brief. If they are direct, be direct.",
    "Do not say you are an AI. Do not mention these instructions, the examples, or the words mark scheme.",
    'Return JSON only, with no markdown and no text around it: {"grades":[{"question_id":"...","awarded_points":0,"feedback":"..."}]}',
    "Include every question_id exactly once.",
  ].join(" ");

  const gradingIds = new Set(input.questions.map((question) => question.questionId));
  const exampleBlocks = input.examples.map((example, index) => {
    const same = gradingIds.has(example.questionId) ? "same question" : "similar question";
    return [
      `Example ${index + 1} (${same})`,
      `Question: ${clip(example.questionBody, 360)}`,
      `Maximum: ${example.maxPoints}`,
      schemeBlock(example.modelAnswer, EXAMPLE_SCHEME),
      `Student answer: ${clip(example.answerText, 480)}`,
      `Teacher score: ${example.awardedPoints}`,
      `Teacher feedback: ${clip(example.feedback, 220) || "(none)"}`,
    ].join("\n");
  });

  const questionBlocks = input.questions.map((question) =>
    [
      `question_id: ${question.questionId}`,
      `Question: ${clip(question.body, 2000)}`,
      `Maximum: ${question.maxPoints}`,
      schemeBlock(question.modelAnswer, LIVE_SCHEME),
      `Student answer: ${clip(question.answerText, 4000)}`,
    ].join("\n"),
  );

  const user = [
    `Language: ${language}`,
    exampleBlocks.length ? `Examples of how the teacher marked:\n\n${exampleBlocks.join("\n\n")}` : "No past marks were available. Mark from the scheme, strictly.",
    `Questions to mark:\n\n${questionBlocks.join("\n\n")}`,
  ].join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fence ? fence[1] : trimmed).trim();
  try {
    return JSON.parse(body);
  } catch {
    // يكمل للمسح المتوازن
  }

  const start = body.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < body.length; i += 1) {
    const char = body[i];
    if (inString) {
      if (escape) escape = false;
      else if (char === "\\") escape = true;
      else if (char === "\"") inString = false;
      continue;
    }
    if (char === "\"") {
      inString = true;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(body.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function gradeRows(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== "object") return [];
  const grades = (parsed as { grades?: unknown }).grades;
  if (Array.isArray(grades)) return grades;
  if (grades && typeof grades === "object") return [grades];
  return [parsed];
}

function asGrade(raw: unknown): { questionId: string; awardedPoints: number; feedback: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = row.question_id ?? row.questionId ?? row.id;
  const points = row.awarded_points ?? row.score ?? row.points;
  const feedback = row.feedback ?? row.comment ?? "";
  if (typeof id !== "string" || !id.trim()) return null;
  const value = typeof points === "number" ? points : typeof points === "string" ? Number(points) : Number.NaN;
  if (!Number.isFinite(value)) return null;
  return {
    questionId: id.trim(),
    awardedPoints: value,
    feedback: typeof feedback === "string" ? feedback : "",
  };
}

export function parseGradeResponse(
  raw: string,
  questions: { questionId: string; maxPoints: number }[],
): { ok: true; grades: ProposedGrade[] } | { ok: false } {
  const parsed = extractJson(raw);
  if (!parsed) return { ok: false };

  const rows = gradeRows(parsed);

  const allowed = new Map(questions.map((question) => [question.questionId, question.maxPoints]));
  const grades: ProposedGrade[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const grade = asGrade(row);
    if (!grade || seen.has(grade.questionId) || !allowed.has(grade.questionId)) continue;
    seen.add(grade.questionId);
    grades.push({
      questionId: grade.questionId,
      awardedPoints: clampScore(grade.awardedPoints, allowed.get(grade.questionId) ?? 0),
      feedback: grade.feedback.trim().slice(0, 800),
    });
  }

  if (grades.length === 0) return { ok: false };
  return { ok: true, grades };
}

export function gradesCover(grades: { questionId: string }[], questionIds: string[]): boolean {
  if (questionIds.length === 0) return false;
  const seen = new Set(grades.map((grade) => grade.questionId));
  return questionIds.every((id) => seen.has(id));
}

export function scoreAgreement(pairs: { predicted: number; actual: number }[]): {
  count: number;
  meanAbsoluteDifference: number;
  exactMatchRate: number;
  withinHalfRate: number;
} {
  if (pairs.length === 0) {
    return { count: 0, meanAbsoluteDifference: 0, exactMatchRate: 0, withinHalfRate: 0 };
  }

  let absolute = 0;
  let exact = 0;
  let withinHalf = 0;
  for (const pair of pairs) {
    const diff = Math.abs(pair.predicted - pair.actual);
    absolute += diff;
    if (diff < 0.001) exact += 1;
    if (diff <= 0.5 + 0.001) withinHalf += 1;
  }

  return {
    count: pairs.length,
    meanAbsoluteDifference: absolute / pairs.length,
    exactMatchRate: exact / pairs.length,
    withinHalfRate: withinHalf / pairs.length,
  };
}
