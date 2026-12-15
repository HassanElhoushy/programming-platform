/**
 * مساعد المذاكرة: التطبيع، حماية أسئلة الامتحان، شكل طلب Gemini،
 * وإن الواجهة بتترسم بالعربي والإنجليزي. مفيش نداء شبكة ولا قاعدة.
 *
 * التشغيل: npx tsx scripts/check-study-assistant.ts
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { StudyChat } from "../src/components/study-chat";
import { canUseStudyAssistant } from "../src/lib/study/access";
import { buildLessonContext } from "../src/lib/study/context";
import {
  containsLongSlice,
  matchProtectedQuestion,
  protectedExamIds,
  QUESTION_STEM_COLUMNS,
  redactExamAsk,
  redactedForModel,
  topicHint,
} from "../src/lib/study/guard";
import { dailyLimitFrom, historyLimitFrom } from "../src/lib/study/limits";
import { studentNav } from "../src/lib/study/nav";
import { RULES_AR, RULES_EN, buildChatMessages } from "../src/lib/study/prompt";
import {
  buildChatRequest,
  chatCompletionsUrl,
  deltaText,
  parseSseData,
  reasoningEffortFor,
} from "../src/lib/study/provider";
import { normalizeAr, overlapScore } from "../src/lib/study/text";
import { cairoDayStart } from "../src/lib/study/time";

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

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai";

/* ---------------------------------------------------------------- نص */
check(
  "تطبيع الألف والياء",
  normalizeAr("  الذكاء   الإصطناعى ") === normalizeAr("الذكاء الاصطناعي"),
);
check("الهمزة على الياء تبقى ياء", normalizeAr("شئ") === "شي");
check("أرقام عربية", normalizeAr("١٢٣") === "123");

check(
  "الدرس المطابق يتقدّم",
  overlapScore("اشرح التشفير المتماثل", "التشفير المتماثل يستخدم مفتاحًا واحدًا") >
    overlapScore("اشرح التشفير المتماثل", "الشبكات العصبية والتعلم العميق"),
);

/* ---------------------------------------------------------------- امتحان */
const exams = [
  { id: "bank", kind: "bank", reveal_answers: false },
  { id: "open", kind: "exam", reveal_answers: false },
  { id: "live", kind: "practice", reveal_answers: true },
  { id: "hidden", kind: "exam", reveal_answers: false },
  { id: "shown", kind: "exam", reveal_answers: true },
];
const attempts = [
  { exam_id: "live", status: "in_progress" },
  { exam_id: "hidden", status: "graded" },
  { exam_id: "shown", status: "graded" },
];
const protectedIds = protectedExamIds(exams, attempts);
check("البنك محمي", protectedIds.has("bank"));
check("امتحان مفتوح من غير محاولة محمي", protectedIds.has("open"));
check("محاولة لسه شغالة محمية حتى لو الإظهار مفتوح", protectedIds.has("live"));
check("بعد التسليم والإظهار مقفول لسه محمي", protectedIds.has("hidden"));
check("بعد التسليم والإظهار مفتوح مش محتاج حماية اللصق", !protectedIds.has("shown"));

const stem = {
  id: "q1",
  body: "وضّح الفرق بين التشفير المتماثل وغير المتماثل، واذكر مثالًا واحدًا على استخدام كل نوع في تأمين البيانات المنقولة عبر الشبكة.",
};
check(
  "لصق السؤال يتصاد",
  matchProtectedQuestion(stem.body, [stem])?.id === "q1",
);
check(
  "سؤال مفهوم قصير مش لصق",
  matchProtectedQuestion("اشرحلي يعني إيه تشفير", [stem]) == null,
);
check(
  "مقتطف طويل",
  containsLongSlice(stem.body, stem.body),
);

const redacted = redactedForModel(stem.body, [stem], "ar");
check("اللصق يتستبدل قبل النموذج", redacted.protected);
check(
  "النص البديل مش فيه مقتطف من السؤال",
  !containsLongSlice(redacted.text, stem.body),
);
const hint = topicHint(stem.body);
check(
  "التلميح أقصر من السؤال ومش مقتطف طويل",
  hint.length > 0 && hint.length < stem.body.length && !containsLongSlice(hint, stem.body),
);
check(
  "الرفض بالإنجليزي من غير نص السؤال",
  !containsLongSlice(redactExamAsk("en", "encryption"), stem.body),
);

/* ---------------------------------------------------------------- طلب Gemini */
check(
  "عنوان المحادثة من غير تكرار المسار",
  chatCompletionsUrl(`${GEMINI}/`) === `${GEMINI}/chat/completions` &&
    chatCompletionsUrl(`${GEMINI}/chat/completions`) === `${GEMINI}/chat/completions`,
);

const flash = buildChatRequest({
  baseUrl: GEMINI,
  model: "gemini-2.5-flash-lite",
  apiKey: "secret-key-should-not-leak",
  messages: [{ role: "user", content: "مرحبًا" }],
  maxTokens: 700,
});
check("الرابط هو chat completions", flash.url === `${GEMINI}/chat/completions`);
check("المفتاح مش في الرابط", !flash.url.includes("secret-key"));
check("المفتاح في الترويسة بس", flash.headers.Authorization === "Bearer secret-key-should-not-leak");
check("تفكير 2.5 متقفل", flash.body.reasoning_effort === "none");
check("البث شغّال ومفيش أدوات", flash.body.stream === true && !("tools" in flash.body));
check("مفيش embeddings في الطلب", !flash.url.includes("embeddings"));

const newer = reasoningEffortFor("gemini-3.1-flash-lite", GEMINI);
check("Gemini 3 أقل تفكير مسموح", newer === "minimal");
const openai = buildChatRequest({
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: "sk-test",
  messages: [{ role: "user", content: "hi" }],
  maxTokens: 200,
});
check("مزوّد تاني من غير reasoning_effort", !("reasoning_effort" in openai.body));
check(
  "تجاوز يدوي",
  reasoningEffortFor("gemini-2.5-flash-lite", GEMINI, "low") === "low",
);

const chunk = {
  choices: [
    {
      delta: {
        content: [{ text: "شرح" }],
        reasoning_content: "لا يظهر",
      },
    },
  ],
};
check("الرد ياخد النص ويتجاهل التفكير", deltaText(chunk) === "شرح");
check("نهاية البث", parseSseData("data: [DONE]") === "done");
check(
  "سطر JSON",
  deltaText(parseSseData('data: {"choices":[{"delta":{"content":"أ"}}]}')) === "أ",
);

/* ---------------------------------------------------------------- سياق */
const context = buildLessonContext({
  focusId: "l1",
  question: "التشفير المتماثل",
  focusChars: 20,
  extraChars: 30,
  extraLessons: 1,
  lessons: [
    { id: "l1", label: "الفصل الثاني · الدرس الأول", title: "التشفير", text: "أ".repeat(80) },
    {
      id: "l2",
      label: "الفصل الثاني · الدرس الثاني",
      title: "الشبكات",
      text: "التشفير المتماثل يستخدم مفتاح واحد للطرفين",
    },
    { id: "l3", label: "الفصل السابع · الدرس الأول", title: "التعلم", text: "الشبكات العصبية" },
  ],
});
check("نص الدرس الحالي موجود ومقصوص", context.hasBody && context.text.includes("الفصل الثاني · الدرس الأول") && context.text.includes("…"));
check("درس مطابق يتضاف", context.text.includes("الدرس الثاني"));
check("درس بعيد مش بيتضاف", !context.text.includes("الفصل السابع"));

const empty = buildLessonContext({
  focusId: null,
  question: "أي حاجة",
  lessons: [{ id: "l1", label: "الفصل الأول · الدرس الأول", title: "تطور التكنولوجيا", text: "" }],
});
check("من غير نص مقروء نقول كده", !empty.hasBody && empty.text.includes("من غير نص مقروء"));

const prompt = buildChatMessages({
  locale: "ar",
  context: empty.text,
  hasBody: false,
  history: [
    { role: "user", content: "قديم" },
    { role: "assistant", content: "رد" },
  ],
  userContent: "سؤال",
  historyLimit: 10,
});
check("التعليمات بتمنع الاختراع", prompt[0].content.includes("متخترعش"));
check("التعليمات بتمنع إجابة الامتحان", prompt[0].content.includes("امتحان"));
check("من غير نص يقول مش متاح", prompt[0].content.includes("مش متاح للقراءة"));
check("سؤال الطالب آخر رسالة", prompt[prompt.length - 1].content === "سؤال");

const english = buildChatMessages({
  locale: "en",
  context: "Chapter 1",
  hasBody: true,
  history: Array.from({ length: 6 }, (_, i) => ({
    role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
    content: `turn ${i}`,
  })),
  userContent: "What is encryption?",
  historyLimit: 2,
});
check("الإنجليزي بيمنع المفتاح", english[0].content.includes("answer key"));
check("التاريخ بيتقص", english.length === 1 + 2 + 1);
check("قواعد العربي والإنجليزي موجودين", RULES_AR.includes("العامية") && RULES_EN.includes("Programming"));

/* ---------------------------------------------------------------- حدود ووصول */
check("الحد الفاضي 15", dailyLimitFrom(undefined) === 15);
check("الحد بيتقصم", dailyLimitFrom("0") === 1 && dailyLimitFrom("999") === 100);
check("تاريخ المحادثة", historyLimitFrom("1") === 2);
check(
  "طالب مفعّل وبس",
  canUseStudyAssistant({ role: "student", status: "active" }, true) &&
    !canUseStudyAssistant({ role: "student", status: "pending" }, true) &&
    !canUseStudyAssistant({ role: "student", status: "blocked" }, true) &&
    !canUseStudyAssistant({ role: "admin", status: "active" }, true) &&
    !canUseStudyAssistant({ role: "student", status: "active" }, false),
);

const navOff = studentNav("ar", false).map((item) => item.href);
const navOn = studentNav("en", true).map((item) => item.href);
check(
  "من غير مفتاح الشريط زي ما كان",
  navOff.join(",") === "/dashboard,/content,/bank,/results",
);
check("اسأل بعد المحتوى وللغات بالإنجليزي", navOn[2] === "/study");

/* ---------------------------------------------------------------- توقيت القاهرة */
const instant = new Date("2026-07-15T22:30:00.000Z");
const start = cairoDayStart(instant);
const cairoHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
}).format(start);
const cairoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(instant);
const startDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(start);
check(
  "بداية اليوم منتصف الليل في القاهرة",
  cairoHour === "00:00" && startDay === cairoDay && start.getTime() <= instant.getTime(),
);

/* ---------------------------------------------------------------- أعمدة السؤال */
check("نص السؤال بس من غير مفتاح", QUESTION_STEM_COLUMNS === "id, body");

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
}

const root = dirname(fileURLToPath(import.meta.url));
const files: string[] = [];
walk(join(root, "../src/lib/study"), files);
walk(join(root, "../src/app/api/study"), files);
files.push(join(root, "../src/components/study-chat.tsx"));
const leaked = files.filter((file) => readFileSync(file, "utf8").includes("question_keys"));
check("كود المساعد مش بيلمس question_keys", leaked.length === 0, leaked.join(", "));

/* ---------------------------------------------------------------- رسم */
const arabicHtml = renderToStaticMarkup(
  createElement(StudyChat, {
    locale: "ar",
    lessonId: "11111111-1111-4111-8111-111111111111",
    heading: "اسأل عن الدرس",
    messages: [],
    remaining: 15,
    limit: 15,
  }),
);
const englishHtml = renderToStaticMarkup(
  createElement(StudyChat, {
    locale: "en",
    lessonId: null,
    heading: "Ask about this lesson",
    messages: [{ id: "1", speaker: "assistant", body: "From the lesson." }],
    remaining: 0,
    limit: 15,
  }),
);
check("الواجهة العربية فيها العنوان والتلميح", arabicHtml.includes("اسأل عن الدرس") && arabicHtml.includes("امتحانات"));
check("واجهة اللغات إنجليزي", englishHtml.includes("Ask about this lesson") && englishHtml.includes("left today"));
check("خلّصت الرسائل يظهر للطالب", englishHtml.includes("used today"));

console.log("");
console.log(`${pass} نجح، ${fail} فشل`);
if (fail > 0) process.exit(1);
