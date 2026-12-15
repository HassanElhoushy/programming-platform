import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { UiLocale } from "@/lib/format";
import { canUseStudyAssistant } from "@/lib/study/access";
import { studyAssistantConfigured, studySettings } from "@/lib/study/config";
import { countToday, latestConversationId, listMessages, type StoredMessage } from "@/lib/study/store";

export interface StudyPanel {
  lessonId: string | null;
  messages: StoredMessage[];
  remaining: number;
  limit: number;
  locale: UiLocale;
}

export type StudyPanelResult =
  | { status: "disabled" }
  | { status: "error" }
  | { status: "ready"; panel: StudyPanel };

export async function loadStudyPanel(
  supabase: SupabaseClient,
  profile: { id: string; role: string; status: string; track: string },
  lessonId: string | null,
): Promise<StudyPanelResult> {
  if (!canUseStudyAssistant(profile, studyAssistantConfigured())) {
    return { status: "disabled" };
  }

  const locale: UiLocale = profile.track === "en" ? "en" : "ar";
  const limit = studySettings().dailyLimit;
  const found = await latestConversationId(supabase, profile.id, lessonId);
  if (!found.ok) return { status: "error" };

  let messages: StoredMessage[] = [];
  if (found.id) {
    const listed = await listMessages(supabase, found.id, 40);
    if (!listed) return { status: "error" };
    messages = listed;
  }

  const used = await countToday(supabase, profile.id);
  const remaining = Math.max(0, limit - (used ?? 0));

  return {
    status: "ready",
    panel: { lessonId, messages, remaining, limit, locale },
  };
}
