/**
 * منطق تصحيح المقالي بلا شبكة وبلا قاعدة.
 *
 * التشغيل: npx tsx scripts/check-ai-grading.ts
 */

import { readFileSync } from "node:fs";

import { pauseBeforeNextGrade } from "../src/lib/ai/batch";
import {
  buildChatBody,
  chatCompletionsUrl,
  defaultGeminiReasoningEffort,
  GEMINI_GRADING_FALLBACK_MODEL,
  GEMINI_GRADING_MODEL,
  GEMINI_OPENAI_BASE_URL,
  GRADING_CALL_TIMEOUT_MS,
  GRADING_MAX_TOKENS,
  gradingFailureMessage,
  nextGradingTimeoutMs,
  postChatCompletion,
  rateLimitWaitMs,
  recoverChatAttempt,
  resolveGradingModel,
  resolveGradingReasoningInput,
  resolveReasoningEffort,
  usesGeminiEndpoint,
  type ChatConfig,
} from "../src/lib/ai/chat";
import {
  buildGradingMessages,
  canApplyAiGrade,
  clampScore,
  emptyFeedback,
  gradesCover,
  parseGradeResponse,
  rankExamples,
  scoreAgreement,
  scrubSecret,
  type GradedExample,
} from "../src/lib/ai/essay-grade";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

check("درجة سالبة تبقى صفر", clampScore(-3, 5) === 0);
check("درجة أعلى من النهاية تُقص", clampScore(9, 5) === 5);
check("1.2 تتقرب لنص درجة", clampScore(1.2, 5) === 1);
check("1.3 تتقرب لـ 1.5", clampScore(1.3, 5) === 1.5);
check("قيمة مش رقم تبقى صفر", clampScore(Number.NaN, 5) === 0);
check("نهاية صفر ما ترفعش الدرجة", clampScore(1, 0) === 0);

check("درجة ليها وقت ما تتكتبش فوقها", canApplyAiGrade("2026-01-01T00:00:00Z") === false);
check("سؤال لسه ما اتصححش يتكتب", canApplyAiGrade(null) === true);
check("وقت فاضي يتكتب", canApplyAiGrade("") === true);

check("إجابة فاضية بالعربي", emptyFeedback("ar") === "الإجابة فاضية.");
check("إجابة فاضية بالإنجليزي", emptyFeedback("en") === "No answer was written.");
check("المفتاح يتشال من الملاحظة", scrubSecret(`انظر ${"secret-key"} هنا`, "secret-key") === "انظر  هنا");

const questions = [
  { questionId: "q1", maxPoints: 4 },
  { questionId: "q2", maxPoints: 2 },
];
const parsed = parseGradeResponse(
  "```json\n{\"grades\":[{\"question_id\":\"q1\",\"awarded_points\":5,\"feedback\":\"ناقص\"},{\"question_id\":\"other\",\"score\":1,\"feedback\":\"x\"},{\"questionId\":\"q2\",\"score\":\"1.2\",\"comment\":\"good\"}]}\n```",
  questions,
);
check("الرد يتقرأ من داخل السياج", parsed.ok);
if (parsed.ok) {
  const first = parsed.grades.find((grade) => grade.questionId === "q1");
  const second = parsed.grades.find((grade) => grade.questionId === "q2");
  check("السؤال الغريب يتجاهل", parsed.grades.length === 2);
  check("الدرجة ما تعديش النهاية", first?.awardedPoints === 4);
  check("اسم الحقل البديل يتقبل", second?.awardedPoints === 1);
  check("الملاحظة الإنجليزية تتساب", second?.feedback === "good");
}
check("رد فاضي يرفض", parseGradeResponse("مش جيسون", questions).ok === false);

const pool: GradedExample[] = [
  {
    questionId: "q1",
    examId: "e1",
    questionBody: "سؤال مختلف تمامًا عن البرمجة",
    maxPoints: 4,
    modelAnswer: null,
    answerText: "إجابة نفس السؤال",
    awardedPoints: 2,
    feedback: "ناقص مثال",
  },
  {
    questionId: "other",
    examId: "e2",
    questionBody: "اشرح الذكاء الاصطناعي التوليدي",
    maxPoints: 5,
    modelAnswer: null,
    answerText: "إجابة قريبة",
    awardedPoints: 3,
    feedback: "كويس",
  },
  {
    questionId: "far",
    examId: "e9",
    questionBody: "what is a for loop",
    maxPoints: 2,
    modelAnswer: null,
    answerText: "unrelated",
    awardedPoints: 1,
    feedback: "no",
  },
];
const ranked = rankExamples(
  { questionId: "q1", examId: "e1", body: "اشرح الذكاء الاصطناعي التوليدي بالتفصيل" },
  pool,
);
check("نفس السؤال يتقدم على الأقرب في النص", ranked[0]?.questionId === "q1", ranked.map((row) => row.questionId).join(","));
check("سؤال إنجليزي بعيد ما يدخلش", ranked.every((row) => row.questionId !== "far"));

const agreement = scoreAgreement([
  { predicted: 2, actual: 2 },
  { predicted: 1, actual: 2 },
  { predicted: 0, actual: 3 },
]);
check("عدد المقارنات", agreement.count === 3);
check("متوسط الفرق المطلق", Math.abs(agreement.meanAbsoluteDifference - (0 + 1 + 3) / 3) < 0.0001);
check("نسبة التطابق", Math.abs(agreement.exactMatchRate - 1 / 3) < 0.0001);
check("قائمة فاضية", scoreAgreement([]).count === 0);

const messages = buildGradingMessages({
  track: "en",
  questions: [
    {
      questionId: "q-en",
      body: "Explain an algorithm",
      maxPoints: 3,
      modelAnswer: "An algorithm is a finite set of steps.\n\nMark scheme:\n- definition (2)\n- example (1)",
      answerText: "It is steps.",
    },
  ],
  examples: [],
});
check("الإنجليزي يطلب إنجليزي", messages[0].content.includes("English"));
check("توزيع الدرجات يظهر في الطلب", messages[1].content.includes("definition (2)"));
check("المفتاح مش في نص الطلب", !messages.some((message) => message.content.includes("secret-key")));

const arabic = buildGradingMessages({
  track: "ar",
  questions: [
    {
      questionId: "q1",
      body: "اشرح الخوارزمية",
      maxPoints: 2,
      modelAnswer: null,
      answerText: "خطوات",
    },
  ],
  examples: ranked,
});
check("العربي يطلب عربي", arabic[0].content.includes("Arabic"));
check("مثال نفس السؤال يتعلم", arabic[1].content.includes("same question"));

const fat = "نقطة ".repeat(2000);
const sized = buildGradingMessages({
  track: "ar",
  questions: [
    { questionId: "live", body: "اشرح الخوارزمية", maxPoints: 4, modelAnswer: fat, answerText: fat },
  ],
  examples: [
    {
      questionId: "live",
      examId: "e",
      questionBody: fat,
      maxPoints: 4,
      modelAnswer: fat,
      answerText: fat,
      awardedPoints: 2,
      feedback: fat,
    },
  ],
});
const sizedUser = sized[1].content;
const exampleSlice = sizedUser.split("Questions to mark:")[0] ?? "";
const liveSlice = sizedUser.split("Questions to mark:")[1] ?? "";
check("مثال المعايرة أقصر من السؤال المتصحح", exampleSlice.length > 0 && exampleSlice.length < liveSlice.length);
check("توزيع السؤال المتصحح يفضل كامل", liveSlice.includes(fat.slice(0, 1400)));
check("المثال ما ياخدش التوزيع كامل", !exampleSlice.includes(fat.slice(0, 1400)));

const studentResult = readFileSync("src/app/(student)/results/[attemptId]/page.tsx", "utf8");
check(
  "نتيجة الطالب من غير ذكر للتصحيح الآلي",
  !studentResult.includes("الذكاء الاصطناعي") &&
    !studentResult.includes("Marked by AI") &&
    !studentResult.includes("marked automatically") &&
    studentResult.includes("Written questions are being graded"),
);
const reviewCard = readFileSync("src/components/review-question.tsx", "utf8");
check(
  "شارة التصحيح الآلي للمدرّس بس",
  reviewCard.includes('viewer === "teacher" && question.grade_source === "ai"'),
);
const grader = readFileSync("src/lib/ai/run.ts", "utf8");
const submitFn = grader.slice(grader.indexOf("export async function autoGradeSubmittedAttempt"));
check("التسليم يبدأ التصحيح في الوضعين", !submitFn.includes('mode !== "auto"'));

const gemini: ChatConfig = {
  apiKey: "secret-key",
  baseUrl: GEMINI_OPENAI_BASE_URL,
  model: GEMINI_GRADING_MODEL,
  reasoningEffort: resolveReasoningEffort(GEMINI_OPENAI_BASE_URL, undefined, GEMINI_GRADING_MODEL),
};
check(
  "عنوان جيميناي الرسمي",
  chatCompletionsUrl(GEMINI_OPENAI_BASE_URL) ===
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
);
check("الشرطة الأخيرة ما تتكررش", chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/`) .includes("/openai/chat/completions"));
check("عنوان فيه المسار ما يتضاعفش", chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/chat/completions`).endsWith("/chat/completions") && !chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/chat/completions`).includes("/chat/completions/chat"));
check("عنوان جيميناي يتعرف", usesGeminiEndpoint(GEMINI_OPENAI_BASE_URL));
check("جيميناي ٤ يبعت تفكير low", gemini.reasoningEffort === "low");

const body = buildChatBody(gemini, messages);
check("الجسم فيه موديل التصحيح", body.model === GEMINI_GRADING_MODEL);
check(
  "موديل التصحيح يتقدم على موديل الشات",
  resolveGradingModel("gemini-4-hydrogen", "gemini-2.5-flash-lite") === "gemini-4-hydrogen",
);
check(
  "موديل التصحيح الفاضي يرجع لموديل الشات",
  resolveGradingModel("  ", "gemini-2.5-flash-lite") === "gemini-2.5-flash-lite",
);
check("من غير أي موديل مفيش تصحيح", resolveGradingModel(undefined, "") === null);
check(
  "تفكير التصحيح يتقدم على تفكير الشات",
  resolveGradingReasoningInput("minimal", "none") === "minimal",
);
check(
  "تفكير التصحيح الفاضي يرجع لتفكير الشات",
  resolveGradingReasoningInput("  ", "none") === "none",
);
check(
  "البديل لو الهيدروجين اترفض",
  GEMINI_GRADING_FALLBACK_MODEL === "gemini-3.8-flash",
);
check("الجسم يطلب جيسون", JSON.stringify(body.response_format) === JSON.stringify({ type: "json_object" }));
check("الجسم فيه low", body.reasoning_effort === "low");
check("حد الإخراج يكفي التفكير والدرجة", body.max_tokens === GRADING_MAX_TOKENS && GRADING_MAX_TOKENS >= 4096);
check("المفتاح مش في الجسم", !JSON.stringify(body).includes("secret-key"));
check(
  "مهلة النداء ٥٠ ثانية جوه حد الدالة",
  GRADING_CALL_TIMEOUT_MS === 50_000 && GRADING_CALL_TIMEOUT_MS < 60_000,
);
check("المحاولة التانية تاخد الباقي", nextGradingTimeoutMs(50_000, 40_000) === 10_000);
check("باقي أقل من ثانية ما يفتحش نداء", nextGradingTimeoutMs(50_000, 49_500) === null);

for (const file of [
  "src/app/admin/(teacher)/grading/page.tsx",
  "src/app/admin/(teacher)/grading/[attemptId]/page.tsx",
  "src/app/(student)/exams/[examId]/page.tsx",
]) {
  check(`مهلة الدالة ٦٠ في ${file}`, readFileSync(file, "utf8").includes("export const maxDuration = 60;"));
}

const openai = buildChatBody(
  {
    apiKey: "secret-key",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    reasoningEffort: resolveReasoningEffort("https://api.openai.com/v1", undefined),
  },
  messages,
);
check("مزود تاني ما يتبعتلوش تفكير", !("reasoning_effort" in openai));
check("off يمنع التفكير حتى على جيميناي", resolveReasoningEffort(GEMINI_OPENAI_BASE_URL, "off") === null);
check("none يتبعت لو اتطلب", resolveReasoningEffort(GEMINI_OPENAI_BASE_URL, "none") === "none");
check("فلاش ٣٫٨ افتراضيًا low", defaultGeminiReasoningEffort("gemini-3.8-flash") === "low");
check("٢٫٥ يقفل التفكير", defaultGeminiReasoningEffort("gemini-2.5-flash-lite") === "none");
check("جيميناي ٣ العادي لسه minimal", defaultGeminiReasoningEffort("gemini-3-flash") === "minimal");
check(
  "البيئة تتقدم على الافتراضي",
  resolveReasoningEffort(GEMINI_OPENAI_BASE_URL, "high", "gemini-3.8-flash") === "high",
);
check("العربي يطلب درجة جزئية", arabic[0].content.includes("0.5") && arabic[0].content.includes("Arabic"));
check("الملاحظة ما تلصقش الإجابة النموذجية", arabic[0].content.includes("Do not paste the model answer"));

const prose = parseGradeResponse(
  'النتيجة:\n{"grades":{"question_id":"q1","awarded_points":1.5,"feedback":"ناقص مثال"}}\nخلص',
  questions,
);
check("جيسون جوه كلام يتقرأ", prose.ok && prose.ok && prose.grades[0]?.awardedPoints === 1.5);
check("التغطية ناقصة", gradesCover([{ questionId: "q1" }], ["q1", "q2"]) === false);
check("التغطية كاملة", gradesCover([{ questionId: "q1" }, { questionId: "q2" }], ["q1", "q2"]));

const baseAttempt = {
  model: "gemini-2.5-flash-lite",
  reasoningEffort: "none" as string | null,
  jsonObject: true,
  fallbackUsed: false,
};
const fallen = recoverChatAttempt(baseAttempt, 404, "models/gemini-2.5-flash-lite is not found", GEMINI_GRADING_FALLBACK_MODEL);
check("٤٠٤ ينقل للفلاش", fallen?.model === GEMINI_GRADING_FALLBACK_MODEL && fallen.fallbackUsed);
check("البديل ما يبعتش none", fallen?.reasoningEffort === "low");
const minimalRejected = recoverChatAttempt(
  { model: "gemini-3.8-flash", reasoningEffort: "minimal", jsonObject: true, fallbackUsed: false },
  400,
  "reasoning_effort minimal is not supported",
  GEMINI_GRADING_FALLBACK_MODEL,
);
check("رفض minimal ينزل لـ low", minimalRejected?.reasoningEffort === "low" && minimalRejected.model === "gemini-3.8-flash");
const noneRejected = recoverChatAttempt(
  { model: "gemini-3.8-flash", reasoningEffort: "none", jsonObject: true, fallbackUsed: false },
  400,
  "Thinking level NONE is not supported for this model",
  GEMINI_GRADING_FALLBACK_MODEL,
);
check("رفض none على ٣٫٨ ينزل لـ low", noneRejected?.reasoningEffort === "low");
check(
  "نفس الموديل ما يتلفش على نفسه",
  recoverChatAttempt(
    { model: GEMINI_GRADING_FALLBACK_MODEL, reasoningEffort: "low", jsonObject: true, fallbackUsed: false },
    404,
    "not found",
    GEMINI_GRADING_FALLBACK_MODEL,
  ) === null,
);
check("انتظار ٤٢٩ ثانية واحدة", rateLimitWaitMs("1", 20_000, 0) === 1_000);
check("ميزانية ضيقة ما تستناش", rateLimitWaitMs("8", 3_000, 0) === null);

check("فاصل الدفعة من أولها", pauseBeforeNextGrade(0, false) === 6_000);
check("نداء بطيء من غير فاصل زيادة", pauseBeforeNextGrade(8_000, false) === 0);
check("بعد حد الطلبات نستنى أطول", pauseBeforeNextGrade(1_000, true) === 15_000);

const modelMissing = gradingFailureMessage({ reason: "model_not_found", status: 404 });
const limited = gradingFailureMessage({ reason: "rate_limit", status: 429 });
check("سبب ٤٠٤ مفهوم", modelMissing.includes("404") && modelMissing.includes("الموديل"));
check("سبب ٤٢٩ مفهوم", limited.includes("429"));
check(
  "الرسالة من غير سر",
  !modelMissing.includes("secret-key") && !limited.includes("Bearer") && !gradingFailureMessage({ reason: "auth", status: 401 }).includes("secret-key"),
);

function textResponse(status: number, text: string, headers?: Record<string, string>) {
  return new Response(text, { status, headers });
}

async function checkNetwork() {
const secret = "secret-key";
const warnings: string[] = [];
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  warnings.push(args.map((part) => String(part)).join(" "));
};
const switched: Record<string, unknown>[] = [];
const switchedResult = await postChatCompletion(
  {
    apiKey: secret,
    baseUrl: GEMINI_OPENAI_BASE_URL,
    model: "gemini-2.5-flash-lite",
    reasoningEffort: "none",
  },
  [{ role: "user", content: "grade" }],
  {
    timeoutMs: 5_000,
    sleepImpl: async () => {},
    fetchImpl: async (_url, init) => {
      switched.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      if (switched.length === 1) return textResponse(404, "models/gemini-2.5-flash-lite is not found");
      return textResponse(200, JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" } }] }));
    },
  },
);
check("النداء التاني على الفلاش", switchedResult.ok && switchedResult.model === GEMINI_GRADING_FALLBACK_MODEL);
check("جسم البديل low", switched[1]?.reasoning_effort === "low");
check("سر المفتاح مش في نتيجة النداء", !JSON.stringify(switchedResult).includes(secret));
check("النجاح ما يتسجلش كفشل", warnings.length === 0);

let slept = 0;
let attempts = 0;
const limitedResult = await postChatCompletion(
  {
    apiKey: secret,
    baseUrl: GEMINI_OPENAI_BASE_URL,
    model: "gemini-3.8-flash",
    reasoningEffort: "low",
  },
  [{ role: "user", content: "grade" }],
  {
    timeoutMs: 20_000,
    sleepImpl: async (ms) => {
      slept += ms;
    },
    fetchImpl: async () => {
      attempts += 1;
      if (attempts === 1) return textResponse(429, "quota exceeded secret-key", { "retry-after": "1" });
      return textResponse(200, JSON.stringify({ choices: [{ message: { content: "```json\n{\"grades\":[]}\n```" } }] }));
    },
  },
);
check("٤٢٩ يتعمله محاولة تانية", limitedResult.ok && attempts === 2 && slept === 1_000);
check("نص الخطأ مش راجع للواجهة", !JSON.stringify(limitedResult).includes(secret));
check("حد الطلبات اللي نجح ما يتسجلش فشل", warnings.length === 0);

const refused = await postChatCompletion(
  {
    apiKey: secret,
    baseUrl: GEMINI_OPENAI_BASE_URL,
    model: "gemini-3.8-flash",
    reasoningEffort: "low",
  },
  [{ role: "user", content: "grade" }],
  {
    timeoutMs: 5_000,
    fallbackModel: null,
    sleepImpl: async () => {},
    fetchImpl: async () => textResponse(401, "invalid api key secret-key"),
  },
);
check("رفض المفتاح من غير نص الخادم", !refused.ok && refused.reason === "auth" && !JSON.stringify(refused).includes(secret));
check("رسالة الرفض فيها الحالة", gradingFailureMessage(refused.ok ? { reason: "http", status: null } : refused).includes("(401)"));

const timedOut = await postChatCompletion(
  {
    apiKey: secret,
    baseUrl: GEMINI_OPENAI_BASE_URL,
    model: "gemini-3.8-flash",
    reasoningEffort: "low",
  },
  [{ role: "user", content: "grade" }],
  {
    timeoutMs: 5_000,
    fetchImpl: async () => {
      const error = new Error("The operation was aborted due to timeout");
      error.name = "TimeoutError";
      throw error;
    },
  },
);
check("انتهاء المهلة سبب واضح", !timedOut.ok && timedOut.reason === "timeout");

const timeoutLog = warnings.find((line) => line.includes("reason=timeout"));
const authLog = warnings.find((line) => line.includes("reason=auth"));
check(
  "مهلة الفشل تتسجل بالموديل والوقت",
  Boolean(
    timeoutLog?.includes("model=gemini-3.8-flash") &&
      timeoutLog.includes("status=none") &&
      timeoutLog.includes("elapsed_ms="),
  ),
);
check(
  "رفض المفتاح يتسجل بالحالة",
  Boolean(authLog?.includes("model=gemini-3.8-flash") && authLog.includes("status=401")),
);
check(
  "سجل الفشل من غير المفتاح ولا نص الخادم",
  warnings.every((line) => !line.includes(secret) && !line.includes("invalid api key") && !line.includes("Bearer")),
);
console.warn = originalWarn;
}

checkNetwork().then(() => {
  console.log(`\n${pass}/${pass + fail}`);
  process.exit(fail === 0 ? 0 : 1);
});
