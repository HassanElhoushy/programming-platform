import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { cairoDayStart } from "@/lib/study/time";

export interface StoredMessage {
  id: string;
  speaker: "user" | "assistant";
  body: string;
}

const RPC_CODES = [
  "DAILY_LIMIT",
  "NOT_ACTIVE",
  "NO_LESSON",
  "NO_CONVERSATION",
  "EMPTY_MESSAGE",
  "BAD_SPEAKER",
] as const;

export type StudyRpcCode = (typeof RPC_CODES)[number] | "UNKNOWN";

export function studyRpcCode(message: string): StudyRpcCode {
  for (const code of RPC_CODES) {
    if (message.includes(code)) return code;
  }
  return "UNKNOWN";
}

export async function countToday(
  supabase: SupabaseClient,
  studentId: string,
): Promise<number | null> {
  const { count, error } = await supabase
    .from("study_messages")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("speaker", "user")
    .gte("created_at", cairoDayStart(new Date()).toISOString());

  if (error) {
    console.error("study count", error.code);
    return null;
  }
  return count ?? 0;
}

export async function latestConversationId(
  supabase: SupabaseClient,
  studentId: string,
  lessonId: string | null,
): Promise<{ ok: true; id: string | null } | { ok: false }> {
  let query = supabase
    .from("study_conversations")
    .select("id")
    .eq("student_id", studentId)
    .order("updated_at", { ascending: false })
    .limit(1);

  query = lessonId ? query.eq("lesson_id", lessonId) : query.is("lesson_id", null);

  const { data, error } = await query.maybeSingle();
  if (error) {
    console.error("study conversation", error.code);
    return { ok: false };
  }
  return { ok: true, id: data?.id ?? null };
}

export async function listMessages(
  supabase: SupabaseClient,
  conversationId: string,
  limit: number,
): Promise<StoredMessage[] | null> {
  const { data, error } = await supabase
    .from("study_messages")
    .select("id, speaker, body")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("study messages", error.code);
    return null;
  }

  const rows: StoredMessage[] = [];
  for (const row of data ?? []) {
    if (row.speaker !== "user" && row.speaker !== "assistant") continue;
    if (typeof row.body !== "string") continue;
    rows.push({ id: row.id, speaker: row.speaker, body: row.body });
  }
  rows.reverse();
  return rows;
}

export async function ensureConversation(
  admin: SupabaseClient,
  studentId: string,
  lessonId: string | null,
): Promise<{ id: string } | { error: StudyRpcCode }> {
  const { data, error } = await admin.rpc("ensure_study_conversation", {
    p_student_id: studentId,
    p_lesson_id: lessonId,
  });

  if (error) return { error: studyRpcCode(error.message) };
  if (typeof data !== "string" || !data) return { error: "UNKNOWN" };
  return { id: data };
}

export async function appendMessage(
  admin: SupabaseClient,
  args: {
    studentId: string;
    conversationId: string;
    speaker: "user" | "assistant";
    body: string;
    dailyLimit: number;
  },
): Promise<{ id: string } | { error: StudyRpcCode }> {
  const { data, error } = await admin.rpc("append_study_message", {
    p_student_id: args.studentId,
    p_conversation_id: args.conversationId,
    p_speaker: args.speaker,
    p_body: args.body,
    p_daily_limit: args.dailyLimit,
  });

  if (error) return { error: studyRpcCode(error.message) };
  if (typeof data !== "string" || !data) return { error: "UNKNOWN" };
  return { id: data };
}

export async function releaseMessage(
  admin: SupabaseClient,
  studentId: string,
  messageId: string,
): Promise<void> {
  const { error } = await admin.rpc("release_study_message", {
    p_student_id: studentId,
    p_message_id: messageId,
  });
  if (error) console.error("study release", error.code);
}
