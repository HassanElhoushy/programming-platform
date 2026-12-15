/**
 * حماية أسئلة الامتحان والتدريب والبنك.
 *
 * جدول المفاتيح لا يُجلب أصلًا. هنا بنكتشف إن الطالب لصق نص
 * سؤال لسه ممكن يتصحّح عليه، فنستبدل الرسالة قبل ما توصل للنموذج.
 * الشرح العام من نص الدرس مسموح. الإجابة الجاهزة لا.
 */

import { normalizeAr, tokens } from "@/lib/study/text";

/** أعمدة نص السؤال فقط. المفتاح في جدول تاني ومش بيتطلب. */
export const QUESTION_STEM_COLUMNS = "id, body";

export interface Stem {
  id: string;
  body: string;
}

export interface ExamRow {
  id: string;
  kind: string;
  reveal_answers: boolean;
}

export interface AttemptRow {
  exam_id: string;
  status: string;
}

// «مفتاح» لوحدها بتتلخبط مع درس التشفير، فمش في القائمة.
const ANSWER_INTENT =
  /اجاب|اجابه|الاجابه|الحل|الاختيار الصح|الاختيار الصحيح|نموذج الاجاب|model answer|mark scheme|which option|correct option|the answer/i;

/**
 * امتحان أو تدريب لسه الطالب يقدر يمتحن فيه، أو سلّمه والإظهار مقفول،
 * أو أي سؤال بنك. بعد التسليم وفتح الإظهار الطالب شايف المفتاح في صفحة
 * النتيجة، فالمساعد مش محتاج يحمي السؤال ده بالتحديد — وبرضه مش بنجيب المفتاح.
 */
export function protectedExamIds(exams: ExamRow[], attempts: AttemptRow[]): Set<string> {
  const statusByExam = new Map<string, string>();
  for (const attempt of attempts) {
    const prev = statusByExam.get(attempt.exam_id);
    if (!prev || attempt.status === "in_progress") {
      statusByExam.set(attempt.exam_id, attempt.status);
    }
  }

  const ids = new Set<string>();
  for (const exam of exams) {
    if (exam.kind === "bank") {
      ids.add(exam.id);
      continue;
    }
    const status = statusByExam.get(exam.id);
    const finished = status === "submitted" || status === "graded";
    if (!finished || !exam.reveal_answers) ids.add(exam.id);
  }
  return ids;
}

function distinctive(text: string): string[] {
  return tokens(text);
}

/** مقتطف طويل من السؤال ظاهر في رسالة الطالب. */
export function containsLongSlice(message: string, question: string, min = 40): boolean {
  const hay = normalizeAr(message);
  const needle = normalizeAr(question);
  if (needle.length < min || hay.length < min) return false;
  for (let i = 0; i + min <= needle.length; i += 20) {
    if (hay.includes(needle.slice(i, i + min))) return true;
  }
  return false;
}

export function matchProtectedQuestion(message: string, stems: Stem[]): Stem | null {
  const msgTokens = new Set(distinctive(message));
  const wantsAnswer = ANSWER_INTENT.test(normalizeAr(message));
  let best: { stem: Stem; score: number } | null = null;

  for (const stem of stems) {
    const words = distinctive(stem.body);
    if (containsLongSlice(message, stem.body)) return stem;
    if (words.length < 4) continue;

    let hit = 0;
    for (const word of words) {
      if (msgTokens.has(word)) hit += 1;
    }
    const ratio = hit / words.length;
    const pasted = hit >= 4 && ratio >= 0.65;
    const asked = wantsAnswer && hit >= 3 && ratio >= 0.5;
    if (!pasted && !asked) continue;
    if (!best || ratio > best.score) best = { stem, score: ratio };
  }

  return best?.stem ?? null;
}

/** تلميح قصير بالموضوع، من غير نص السؤال نفسه. */
export function topicHint(questionBody: string): string {
  const words = distinctive(questionBody).slice(0, 4);
  const hint = words.join(" ");
  return hint.slice(0, 80);
}

export function redactExamAsk(locale: "ar" | "en", hint: string): string {
  if (locale === "en") {
    return [
      "The student pasted an exam, practice, or question-bank item they can still be graded on.",
      "Do not solve it, do not name the correct option, and do not fill a blank they could submit.",
      "Explain only the underlying idea if it is in the lesson text. If it is not, say the answer is not in their lessons.",
      hint ? `Topic words: ${hint}` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return [
    "الطالب لصق سؤال امتحان أو تدريب أو بنك لسه ممكن يتصحّح عليه.",
    "متدّهوش الإجابة، ومتقولش أنهي اختيار صح، ومتملّيش فراغ يقدر ينسخه.",
    "اشرح المفهوم من نص الدرس بس. لو المفهوم مش في النص، قول إن الإجابة مش في الدروس المفتوحة له.",
    hint ? `كلمات من الموضوع: ${hint}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** نص بديل لا يحتوي مقتطفًا طويلًا من السؤال الأصلي. */
export function redactedForModel(
  message: string,
  stems: Stem[],
  locale: "ar" | "en",
): { text: string; protected: boolean } {
  const hit = matchProtectedQuestion(message, stems);
  if (!hit) return { text: message, protected: false };
  return { text: redactExamAsk(locale, topicHint(hit.body)), protected: true };
}
