/**
 * نداء chat completions متوافق مع واجهة OpenAI.
 * المفتاح يُمرَّر وسيطًا ولا يُقرأ هنا، حتى يبقى هذا الملف قابلًا
 * للاستيراد من سكربت الفحص بلا server-only.
 *
 * جوجل جيميناي عبر الواجهة المتوافقة:
 *   https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
 * والمفتاح في ترويسة Authorization: Bearer.
 */

export const GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

/** موديل فلاش رخيص ظاهر في أمثلة واجهة جيميناي المتوافقة. */
export const GEMINI_FLASH_MODEL = "gemini-3.8-flash";

const REASONING_LEVELS = new Set(["none", "minimal", "low", "medium", "high"]);

export interface ChatConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoningEffort: string | null;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export function usesGeminiEndpoint(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname === "generativelanguage.googleapis.com";
  } catch {
    return baseUrl.includes("generativelanguage.googleapis.com");
  }
}

export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  return `${trimmed}/chat/completions`;
}

/**
 * جيميناي يفكّر افتراضيًا، وهذا يأكل وقت الطلب على الباقة المجانية.
 * minimal هو أقل عمق تقبله موديلات فلاش الحديثة. المزود الآخر لا
 * يستلم الحقل إلا لو طُلب صراحة، لأن بعض الموديلات ترفضه.
 */
export function resolveReasoningEffort(baseUrl: string, envValue: string | undefined): string | null {
  const raw = envValue?.trim().toLowerCase();
  if (raw === "off") return null;
  if (raw && REASONING_LEVELS.has(raw)) return raw;
  if (usesGeminiEndpoint(baseUrl)) return "minimal";
  return null;
}

export function buildChatBody(config: ChatConfig, messages: ChatMessage[]): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: 1200,
    response_format: { type: "json_object" },
  };
  if (config.reasoningEffort) body.reasoning_effort = config.reasoningEffort;
  return body;
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

export type ChatFailure = "timeout" | "http" | "empty";

export async function postChatCompletion(
  config: ChatConfig,
  messages: ChatMessage[],
  opts: { timeoutMs: number },
): Promise<{ ok: true; content: string } | { ok: false; reason: ChatFailure }> {
  const body = buildChatBody(config, messages);
  const url = chatCompletionsUrl(config.baseUrl);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "TimeoutError" || name === "AbortError") return { ok: false, reason: "timeout" };
      return { ok: false, reason: "http" };
    }

    if (response.ok) {
      const json = (await response.json().catch(() => null)) as {
        choices?: { message?: { content?: unknown } }[];
      } | null;
      const content = messageText(json?.choices?.[0]?.message?.content);
      if (!content.trim()) return { ok: false, reason: "empty" };
      return { ok: true, content };
    }

    const errText = await response.text().catch(() => "");
    if (
      response.status === 400 &&
      "reasoning_effort" in body &&
      /reasoning[_ ]effort/i.test(errText)
    ) {
      delete body.reasoning_effort;
      continue;
    }
    if (response.status === 400 && body.response_format && /response_format/i.test(errText)) {
      delete body.response_format;
      continue;
    }
    return { ok: false, reason: "http" };
  }

  return { ok: false, reason: "http" };
}
