import "server-only";

import {
  dailyLimitFrom,
  historyLimitFrom,
  maxOutputFrom,
} from "@/lib/study/limits";

/** واجهة Gemini المتوافقة مع OpenAI. من غير /chat/completions في الآخر. */
export const DEFAULT_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai";

/** أرخص فئة Flash التفكير فيها يتقفل. لو المفتاح جديد ورفضها، غيّر AI_MODEL. */
export const DEFAULT_MODEL = "gemini-2.5-flash-lite";

export function studyAssistantConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY?.trim());
}

export function studySettings() {
  return {
    apiKey: process.env.AI_API_KEY?.trim() ?? "",
    baseUrl: process.env.AI_BASE_URL?.trim() || DEFAULT_BASE_URL,
    model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
    dailyLimit: dailyLimitFrom(process.env.AI_DAILY_MESSAGE_LIMIT),
    history: historyLimitFrom(process.env.AI_HISTORY_MESSAGES),
    maxOutput: maxOutputFrom(process.env.AI_MAX_OUTPUT_TOKENS),
    reasoning: process.env.AI_REASONING_EFFORT,
  };
}
