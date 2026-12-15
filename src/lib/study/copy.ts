import type { UiLocale } from "@/lib/format";

export interface StudyCopy {
  headingLesson: string;
  headingGeneral: string;
  hint: string;
  placeholder: string;
  send: string;
  remaining: (left: number, limit: number) => string;
  empty: string;
  thinking: string;
  tooLong: string;
  writeFirst: string;
  daily: string;
  pending: string;
  unavailable: string;
  busy: string;
  failed: string;
  notFound: string;
}

const AR: StudyCopy = {
  headingLesson: "اسأل عن الدرس",
  headingGeneral: "اسأل عن المنهج",
  hint: "بجاوب من نص دروسك المفتوحة. مش هديك إجابات الامتحانات.",
  placeholder: "اكتب سؤالك عن الدرس",
  send: "ابعت",
  remaining: (left, limit) => `فاضل ${left} من ${limit} النهاردة`,
  empty: "اسأل عن فكرة في الدرس، وأنا أجاوب من النص اللي قدامك.",
  thinking: "بيفكر…",
  tooLong: "الرسالة طويلة أوي. قصّرها وابعته.",
  writeFirst: "اكتب السؤال الأول.",
  daily: "خلّصت رسائل النهاردة. تقدر تسأل تاني بكرة.",
  pending: "المساعد متاح بعد ما المدرّس يفعّل حسابك.",
  unavailable: "المساعد مش قادر يفتح دلوقتي. حاول تاني بعد شوية.",
  busy: "المساعد مشغول دلوقتي. استنى دقيقة وحاول تاني.",
  failed: "المساعد مش قادر يرد دلوقتي. حاول تاني بعد شوية.",
  notFound: "الدرس ده مش متاح لحسابك.",
};

const EN: StudyCopy = {
  headingLesson: "Ask about this lesson",
  headingGeneral: "Ask about the course",
  hint: "Answers come from your open lessons. Exam answers stay hidden.",
  placeholder: "Ask about the lesson",
  send: "Send",
  remaining: (left, limit) => `${left} of ${limit} left today`,
  empty: "Ask about an idea in the lesson. The answer comes from the text in front of you.",
  thinking: "Thinking…",
  tooLong: "That message is too long. Shorten it and send it again.",
  writeFirst: "Write a question first.",
  daily: "You've used today's messages. You can ask again tomorrow.",
  pending: "The assistant is available after your account is activated.",
  unavailable: "The assistant can't open right now. Try again in a little while.",
  busy: "The assistant is busy right now. Wait a minute and try again.",
  failed: "The assistant can't answer right now. Try again in a little while.",
  notFound: "This lesson isn't open for your account.",
};

export function studyCopy(locale: UiLocale): StudyCopy {
  return locale === "en" ? EN : AR;
}
