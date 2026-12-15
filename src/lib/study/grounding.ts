import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { UiLocale } from "@/lib/format";
import { lessonPath } from "@/lib/format";
import { buildLessonContext, type LessonCorpus } from "@/lib/study/context";
import { extractPdfText } from "@/lib/study/pdf-text";
import { overlapScore } from "@/lib/study/text";

const MAX_EXTRACT = 3;
const MAX_BYTES = 8 * 1024 * 1024;

interface FileBits {
  id: string;
  path: string;
  size: number | null;
  text: string | null;
  cached: boolean;
}

interface LessonBits {
  id: string;
  label: string;
  title: string;
  files: FileBits[];
}

function nested<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/**
 * نص الدروس المفتوحة لهذا الطالب. الملفات بتيجي من جلسته فـ RLS هي
 * اللي بتحدد إيه المسموح. التخزين نفسه مقفول، فالتحميل بالمفتاح السرّي
 * بعد القائمة دي بس.
 */
export async function groundLessons(args: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  lessonId: string | null;
  question: string;
  locale: UiLocale;
}): Promise<{ context: string; hasBody: boolean }> {
  const { data, error } = await args.supabase
    .from("lesson_files")
    .select(
      "id, storage_path, size_bytes, lesson_id, lessons(id, title, position, kind, chapters(title, position, kind, track))",
    )
    .is("archived_at", null);

  if (error) {
    console.error("study files", error.code);
    return asContext(
      buildLessonContext({
        focusId: args.lessonId,
        question: args.question,
        lessons: [],
      }),
    );
  }

  const lessons = groupLessons(data ?? [], args.locale);
  await includeFocusLesson(args.supabase, lessons, args.lessonId, args.locale);
  await fillCache(args.supabase, lessons);
  await extractMissing(args.admin, lessons, args.lessonId, args.question);

  const corpus: LessonCorpus[] = lessons.map((lesson) => ({
    id: lesson.id,
    label: lesson.label,
    title: lesson.title,
    text: lesson.files
      .map((file) => file.text?.trim() ?? "")
      .filter(Boolean)
      .join("\n\n"),
  }));

  return asContext(
    buildLessonContext({
      focusId: args.lessonId,
      question: args.question,
      lessons: corpus,
    }),
  );
}

function asContext(built: { text: string; hasBody: boolean }) {
  return { context: built.text, hasBody: built.hasBody };
}

async function includeFocusLesson(
  supabase: SupabaseClient,
  lessons: LessonBits[],
  lessonId: string | null,
  locale: UiLocale,
) {
  if (!lessonId || lessons.some((lesson) => lesson.id === lessonId)) return;

  const { data, error } = await supabase
    .from("lessons")
    .select("id, title, position, kind, chapters(position, kind)")
    .eq("id", lessonId)
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("study focus lesson", error.code);
    return;
  }

  const chapter = nested(
    data.chapters as { position: number; kind: string } | { position: number; kind: string }[] | null,
  );
  if (!chapter) return;

  lessons.unshift({
    id: data.id,
    label: lessonPath(chapter.position, data.position, data.kind, chapter.kind, locale),
    title: data.title,
    files: [],
  });
}

function groupLessons(
  rows: {
    id: string;
    storage_path: string;
    size_bytes: number | null;
    lesson_id: string;
    lessons: unknown;
  }[],
  locale: UiLocale,
): LessonBits[] {
  const byId = new Map<string, LessonBits>();

  for (const row of rows) {
    const lesson = nested(
      row.lessons as {
        id: string;
        title: string;
        position: number;
        kind: string;
        chapters: unknown;
      } | null,
    );
    if (!lesson) continue;
    const chapter = nested(
      lesson.chapters as {
        title: string;
        position: number;
        kind: string;
        track: string;
      } | null,
    );
    if (!chapter) continue;

    let entry = byId.get(lesson.id);
    if (!entry) {
      entry = {
        id: lesson.id,
        label: lessonPath(
          chapter.position,
          lesson.position,
          lesson.kind,
          chapter.kind,
          locale,
        ),
        title: lesson.title,
        files: [],
      };
      byId.set(lesson.id, entry);
    }
    entry.files.push({
      id: row.id,
      path: row.storage_path,
      size: row.size_bytes,
      text: null,
      cached: false,
    });
  }

  return [...byId.values()];
}

async function fillCache(supabase: SupabaseClient, lessons: LessonBits[]) {
  const files = lessons.flatMap((lesson) => lesson.files);
  if (files.length === 0) return;

  const cached = new Map<string, { body: string; source_bytes: number | null }>();
  for (let offset = 0; offset < files.length; offset += 50) {
    const slice = files.slice(offset, offset + 50).map((file) => file.id);
    const { data, error } = await supabase
      .from("lesson_file_text")
      .select("file_id, body, source_bytes")
      .in("file_id", slice);
    if (error) {
      console.error("study file text", error.code);
      return;
    }
    for (const row of data ?? []) {
      cached.set(row.file_id, { body: row.body ?? "", source_bytes: row.source_bytes });
    }
  }

  for (const file of files) {
    const hit = cached.get(file.id);
    if (!hit) continue;
    if (file.size != null && hit.source_bytes != null && hit.source_bytes !== file.size) {
      continue;
    }
    file.text = hit.body;
    file.cached = true;
  }
}

async function extractMissing(
  admin: SupabaseClient,
  lessons: LessonBits[],
  focusId: string | null,
  question: string,
) {
  const ordered = [...lessons].sort((a, b) => {
    if (a.id === focusId) return -1;
    if (b.id === focusId) return 1;
    const scoreA = overlapScore(question, `${a.label}\n${a.title}`);
    const scoreB = overlapScore(question, `${b.label}\n${b.title}`);
    return scoreB - scoreA;
  });

  let extracted = 0;
  for (const lesson of ordered) {
    if (extracted >= MAX_EXTRACT) break;
    if (focusId && lesson.id !== focusId && overlapScore(question, `${lesson.label}\n${lesson.title}`) === 0) {
      continue;
    }
    for (const file of lesson.files) {
      if (extracted >= MAX_EXTRACT) break;
      if (file.cached) continue;
      const text = await readOne(admin, file);
      file.text = text;
      file.cached = true;
      extracted += 1;
    }
  }
}

async function readOne(admin: SupabaseClient, file: FileBits): Promise<string> {
  if (file.size != null && file.size > MAX_BYTES) {
    await remember(admin, file.id, "", file.size);
    return "";
  }

  const { data, error } = await admin.storage.from("files").download(file.path);
  if (error || !data) {
    console.error("study download", error?.name ?? "empty");
    return "";
  }
  if (data.size > MAX_BYTES) {
    await remember(admin, file.id, "", data.size);
    return "";
  }

  try {
    const bytes = new Uint8Array(await data.arrayBuffer());
    const text = await extractPdfText(bytes);
    await remember(admin, file.id, text, file.size ?? bytes.byteLength);
    return text;
  } catch (err) {
    console.error("study pdf", err instanceof Error ? err.name : "pdf");
    return "";
  }
}

async function remember(
  admin: SupabaseClient,
  fileId: string,
  body: string,
  sourceBytes: number,
) {
  const { error } = await admin.from("lesson_file_text").upsert({
    file_id: fileId,
    body: body.slice(0, 30000),
    source_bytes: sourceBytes,
    extracted_at: new Date().toISOString(),
  });
  if (error) console.error("study cache", error.code);
}
