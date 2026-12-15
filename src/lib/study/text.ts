/**
 * تطبيع عربي مطابق لـ public.normalize_ar: تشكيل وتطويل، وألف وياء وتاء
 * مربوطة، وهمزات، وأرقام عربية. المقارنة بين سؤال الطالب ونص الدرس تقوم عليه.
 */

const DIACRITICS = /[ًٌٍَُِّْـٰ]/g;

const STOP = new Set([
  "في",
  "من",
  "على",
  "الي",
  "إلى",
  "عن",
  "ان",
  "أن",
  "هذا",
  "هذه",
  "التي",
  "الذي",
  "ما",
  "هو",
  "هي",
  "او",
  "أو",
  "ثم",
  "بعد",
  "قبل",
  "مع",
  "كل",
  "قد",
  "لم",
  "لن",
  "كان",
  "كانت",
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "what",
  "how",
  "why",
  "are",
  "was",
  "you",
  "your",
]);

export function normalizeAr(input: string): string {
  const folded = input
    .toLowerCase()
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠۰]/g, "0")
    .replace(/[١۱]/g, "1")
    .replace(/[٢۲]/g, "2")
    .replace(/[٣۳]/g, "3")
    .replace(/[٤۴]/g, "4")
    .replace(/[٥۵]/g, "5")
    .replace(/[٦۶]/g, "6")
    .replace(/[٧۷]/g, "7")
    .replace(/[٨۸]/g, "8")
    .replace(/[٩۹]/g, "9");

  return folded.replace(/\s+/g, " ").trim();
}

export function tokens(input: string): string[] {
  return normalizeAr(input)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !STOP.has(word));
}

/** كم كلمة من السؤال ظهرت في النص. صفر لو السؤال فاضي. */
export function overlapScore(question: string, text: string): number {
  const wanted = tokens(question);
  if (wanted.length === 0) return 0;
  const have = new Set(tokens(text));
  let hit = 0;
  for (const word of wanted) {
    if (have.has(word)) hit += 1;
  }
  return hit / wanted.length;
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function truncateChars(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const cut = slice.lastIndexOf(" ");
  const base = cut > max * 0.6 ? slice.slice(0, cut) : slice;
  return `${base.trim()}…`;
}
