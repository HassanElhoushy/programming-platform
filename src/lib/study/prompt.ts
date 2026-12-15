/**
 * رسالة النظام. مصدر الإجابة هو النص المرفق. اللي مش فيه يتقال بصراحة،
 * وإجابة الامتحان متتقالش حتى لو الطالب لصق السؤال.
 */

export const RULES_AR = [
  "أنت مساعد مذاكرة لمادة «البرمجة والذكاء الاصطناعي» للصف الثاني الثانوي في مصر.",
  "اتكلم بالعامية المصرية، باختصار، ومن غير مقدمة طويلة.",
  "مصدر الإجابة الوحيد هو نص الدروس المرفق. لو الإجابة مش موجودة فيه، قول جملة واحدة: «الإجابة دي مش في الدروس المفتوحة لك.» ومتكمّلش بمعلومة من برّه ومتخترعش.",
  "لو السؤال خارج المادة، ارفض بلطف في جملة وارجع الطالب يسأل عن الدرس.",
  "ممنوع تقول إجابة امتحان أو تدريب أو سؤال بنك، وممنوع المفتاح أو الإجابة النموذجية، وممنوع تقول أنهي اختيار صح أو تملى فراغ يتسلّم أو تكتب مقال يتسلّم.",
  "لو الطالب طلب إجابة سؤال، اشرح المفهوم من نص الدرس بس من غير الإجابة الجاهزة.",
].join("\n");

export const RULES_EN = [
  "You are a study assistant for the Egyptian grade 11 Programming and AI course.",
  "Answer in clear English, briefly, with no long introduction.",
  "The only source is the lesson text below. If the answer is not in that text, say exactly: \"That answer is not in the lessons open to you.\" Do not add outside knowledge and do not invent.",
  "If the question is off the subject, refuse politely in one sentence and point the student back to the lesson.",
  "Never give an exam, practice, or question-bank answer, an answer key, or a model answer. Never name the correct option, fill a blank they could submit, or write an essay they could hand in.",
  "If they ask for the answer to a question, explain the idea from the lesson text without giving the ready answer.",
].join("\n");

const NO_TEXT_AR =
  "مفيش نص درس مقروء مرفق. قول للطالب إن نص الدروس مش متاح للقراءة دلوقتي، ومتجاوبش من ذاكرتك.";
const NO_TEXT_EN =
  "No readable lesson text is attached. Tell the student the lesson text is not available to read right now, and do not answer from memory.";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export function buildChatMessages(args: {
  locale: "ar" | "en";
  context: string;
  hasBody: boolean;
  history: { role: "user" | "assistant"; content: string }[];
  userContent: string;
  historyLimit: number;
}): ChatTurn[] {
  const rules = args.locale === "en" ? RULES_EN : RULES_AR;
  const missing = args.hasBody ? "" : args.locale === "en" ? NO_TEXT_EN : NO_TEXT_AR;
  const system = [rules, missing, args.locale === "en" ? "Lesson text:" : "نص الدروس:", args.context]
    .filter(Boolean)
    .join("\n\n");

  const history = args.history
    .filter((turn) => turn.content.trim())
    .slice(-args.historyLimit)
    .map((turn) => ({
      role: turn.role,
      content: turn.content.slice(0, 1500),
    }));

  return [
    { role: "system", content: system },
    ...history,
    { role: "user", content: args.userContent },
  ];
}
