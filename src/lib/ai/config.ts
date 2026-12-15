import "server-only";

import { resolveReasoningEffort, type ChatConfig } from "@/lib/ai/chat";

export type AiAvailability = "off" | "incomplete" | "ready";

/**
 * المفتاح هو مفتاح التشغيل. من غيره التصحيح اليدوي كما هو.
 * العنوان والموديل مطلوبان مع المفتاح حتى لا يُرسَل مفتاح جيميناي
 * إلى عنوان مزود آخر بالخطأ.
 */
export function aiAvailability(): AiAvailability {
  const key = Boolean(process.env.AI_API_KEY?.trim());
  if (!key) return "off";
  if (!process.env.AI_BASE_URL?.trim() || !process.env.AI_MODEL?.trim()) return "incomplete";
  return "ready";
}

export function readAiConfig(): ChatConfig | null {
  if (aiAvailability() !== "ready") return null;
  const baseUrl = process.env.AI_BASE_URL!.trim().replace(/\/+$/, "");
  return {
    apiKey: process.env.AI_API_KEY!.trim(),
    baseUrl,
    model: process.env.AI_MODEL!.trim(),
    reasoningEffort: resolveReasoningEffort(baseUrl, process.env.AI_REASONING_EFFORT),
  };
}
