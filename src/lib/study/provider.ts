/**
 * طلب chat completions بصيغة OpenAI. Gemini بتستخدم نفس الشكل على
 * https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
 * بالمفتاح في Authorization: Bearer. مفيش نداء embeddings.
 */

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

const GEMINI_HOST = "generativelanguage.googleapis.com";

export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  return `${trimmed}/chat/completions`;
}

export function isGeminiEndpoint(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).host === GEMINI_HOST;
  } catch {
    return baseUrl.includes(GEMINI_HOST);
  }
}

/**
 * Gemini 2.5 يقبل none فيقفل التفكير المدفوع. Gemini 3 و 4 بترفض none،
 * وأقل حاجة عندهم minimal. أي مزوّد تاني مش بنبعتله الحقل إلا لو اتطلب.
 */
export function reasoningEffortFor(
  model: string,
  baseUrl: string,
  override?: string,
): string | null {
  const explicit = override?.trim();
  if (explicit) return explicit;
  if (!isGeminiEndpoint(baseUrl)) return null;
  if (/2\.5/.test(model)) return "none";
  if (/gemini/i.test(model)) return "minimal";
  return null;
}

export function buildChatRequest(args: {
  baseUrl: string;
  model: string;
  apiKey: string;
  messages: ChatTurn[];
  maxTokens: number;
  reasoningOverride?: string;
}): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const url = chatCompletionsUrl(args.baseUrl);
  const body: Record<string, unknown> = {
    model: args.model,
    messages: args.messages,
    temperature: 0.2,
    max_tokens: args.maxTokens,
    stream: true,
  };
  const effort = reasoningEffortFor(args.model, args.baseUrl, args.reasoningOverride);
  if (effort) body.reasoning_effort = effort;

  return {
    url,
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body,
  };
}

export function contentToString(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof (part as { text: unknown }).text === "string"
      ) {
        return (part as { text: string }).text;
      }
      return "";
    })
    .join("");
}

/** نص الرد الظاهر. تفكير النموذج (reasoning_content) مش بيتاخد. */
export function deltaText(chunk: unknown): string {
  if (!chunk || typeof chunk !== "object") return "";
  const choices = (chunk as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") return "";
  const choice = choices[0] as { delta?: unknown; message?: unknown };
  const fromDelta =
    choice.delta && typeof choice.delta === "object"
      ? (choice.delta as { content?: unknown }).content
      : undefined;
  const fromMessage =
    choice.message && typeof choice.message === "object"
      ? (choice.message as { content?: unknown }).content
      : undefined;
  return contentToString(fromDelta ?? fromMessage);
}

export function chunkHasError(chunk: unknown): boolean {
  if (!chunk || typeof chunk !== "object") return false;
  const obj = chunk as { error?: unknown; choices?: unknown };
  return Boolean(obj.error) && !Array.isArray(obj.choices);
}

/** سطر SSE. [DONE] يعني خلّص. */
export function parseSseData(line: string): unknown | "done" | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload) return null;
  if (payload === "[DONE]") return "done";
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
}
