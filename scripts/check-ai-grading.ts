/**
 * منطق تصحيح المقالي بلا شبكة وبلا قاعدة.
 *
 * التشغيل: npx tsx scripts/check-ai-grading.ts
 */

import {
  buildChatBody,
  chatCompletionsUrl,
  GEMINI_GRADING_FALLBACK_MODEL,
  GEMINI_GRADING_MODEL,
  GEMINI_OPENAI_BASE_URL,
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

const gemini: ChatConfig = {
  apiKey: "secret-key",
  baseUrl: GEMINI_OPENAI_BASE_URL,
  model: GEMINI_GRADING_MODEL,
  reasoningEffort: resolveReasoningEffort(GEMINI_OPENAI_BASE_URL, undefined),
};
check(
  "عنوان جيميناي الرسمي",
  chatCompletionsUrl(GEMINI_OPENAI_BASE_URL) ===
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
);
check("الشرطة الأخيرة ما تتكررش", chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/`) .includes("/openai/chat/completions"));
check("عنوان فيه المسار ما يتضاعفش", chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/chat/completions`).endsWith("/chat/completions") && !chatCompletionsUrl(`${GEMINI_OPENAI_BASE_URL}/chat/completions`).includes("/chat/completions/chat"));
check("عنوان جيميناي يتعرف", usesGeminiEndpoint(GEMINI_OPENAI_BASE_URL));
check("جيميناي يبعت تفكير minimal", gemini.reasoningEffort === "minimal");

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
check("الجسم فيه minimal", body.reasoning_effort === "minimal");
check("المفتاح مش في الجسم", !JSON.stringify(body).includes("secret-key"));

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

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
