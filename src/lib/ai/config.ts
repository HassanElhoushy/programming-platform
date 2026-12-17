import "server-only";

import {
  resolveGradingModel,
  resolveGradingReasoningInput,
  resolveReasoningEffort,
  type ChatConfig,
} from "@/lib/ai/chat";

export type AiAvailability = "off" | "incomplete" | "ready";

/**
 * المفتاح هو مفتاح التشغيل. من غيره التصحيح اليدوي كما هو.
 * العنوان والموديل مطلوبان مع المفتاح حتى لا يُرسَل مفتاح جيميناي
 * إلى عنوان مزود آخر بالخطأ.
 */
export function aiAvailability(): AiAvailability {
  const key = Boolean(process.env.AI_API_KEY?.trim());
  if (!key) return "off";
  const model = resolveGradingModel(process.env.AI_GRADING_MODEL, process.env.AI_MODEL);
  if (!process.env.AI_BASE_URL?.trim() || !model) return "incomplete";
  return "ready";
}

export function readAiConfig(): ChatConfig | null {
  if (aiAvailability() !== "ready") return null;
  const baseUrl = process.env.AI_BASE_URL!.trim().replace(/\/+$/, "");
  const model = resolveGradingModel(process.env.AI_GRADING_MODEL, process.env.AI_MODEL);
  if (!model) return null;
  return {
    apiKey: process.env.AI_API_KEY!.trim(),
    baseUrl,
    model,
    reasoningEffort: resolveReasoningEffort(
      baseUrl,
      resolveGradingReasoningInput(
        process.env.AI_GRADING_REASONING_EFFORT,
        process.env.AI_REASONING_EFFORT,
      ),
      model,
    ),
  };
}
