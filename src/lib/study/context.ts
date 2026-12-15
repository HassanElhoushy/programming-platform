/**
 * اختيار مقاطع الدروس اللي تتبعت مع السؤال.
 * الدروس قليلة (فصل وفيه كام درس)، فالمطابقة بالكلمات تكفي من غير embeddings.
 */

import { overlapScore, truncateChars } from "@/lib/study/text";

export interface LessonCorpus {
  id: string;
  label: string;
  title: string;
  text: string;
}

export function buildLessonContext(args: {
  focusId: string | null;
  question: string;
  lessons: LessonCorpus[];
  focusChars?: number;
  extraLessons?: number;
  extraChars?: number;
}): { text: string; hasBody: boolean } {
  const focusChars = args.focusChars ?? 6000;
  const extraLessons = args.extraLessons ?? 2;
  const extraChars = args.extraChars ?? 2500;

  const blocks: string[] = [];
  let hasBody = false;
  const used = new Set<string>();

  const focus = args.focusId
    ? args.lessons.find((lesson) => lesson.id === args.focusId)
    : undefined;

  if (focus) {
    used.add(focus.id);
    const body = focus.text.trim();
    if (body) hasBody = true;
    blocks.push(formatBlock(focus, body ? truncateChars(body, focusChars) : ""));
  }

  const ranked = args.lessons
    .filter((lesson) => !used.has(lesson.id) && lesson.text.trim())
    .map((lesson) => ({
      lesson,
      score: overlapScore(args.question, `${lesson.label}\n${lesson.title}\n${lesson.text}`),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, extraLessons);

  for (const row of ranked) {
    hasBody = true;
    blocks.push(formatBlock(row.lesson, truncateChars(row.lesson.text.trim(), extraChars)));
  }

  if (!hasBody) {
    const names = args.lessons.map((lesson) => `- ${lesson.label}: ${lesson.title}`);
    const syllabus = names.length
      ? names.join("\n")
      : "(مفيش دروس مفتوحة)";
    return {
      hasBody: false,
      text: `عناوين الدروس المفتوحة، من غير نص مقروء:\n${syllabus}`,
    };
  }

  return { hasBody: true, text: blocks.join("\n\n") };
}

function formatBlock(lesson: LessonCorpus, body: string): string {
  const head = `[${lesson.label} — ${lesson.title}]`;
  if (!body) return `${head}\n(نص هذا الدرس مش مقروء من الملف)`;
  return `${head}\n${body}`;
}
