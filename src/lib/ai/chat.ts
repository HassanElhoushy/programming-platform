/**
 * نداء chat completions متوافق مع واجهة OpenAI.
 * المفتاح يُمرَّر وسيطًا ولا يُقرأ هنا، حتى يبقى هذا الملف قابلًا
 * للاستيراد من سكربت الفحص بلا server-only.
 *
 * جوجل جيميناي عبر الواجهة المتوافقة:
 *   https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
 * والمفتاح في ترويسة Authorization: Bearer.
 * https://ai.google.dev/gemini-api/docs/openai
 */

export const GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

/**
 * موديل جيميناي ٤ الحالي في أمثلة واجهة OpenAI. مش افتراض التشغيل:
 * AI_GRADING_MODEL ثم AI_MODEL هما اللي بيتبعتوا. الهيدروجين هنا
 * عشان الفحص يعرف الاسم الصالح، ولو الاتنين فاضيين التصحيح يتقفل.
 */
export const GEMINI_GRADING_MODEL = "gemini-4-hydrogen";

/**
 * لو الموديل المتظبط رجع 404 — زي gemini-2.5-flash-lite على مشروع
 * جديد من أول ديسمبر ٢٠٢٦. فلاش ٣٫٨ شغال على الباقة المجانية.
 */
export const GEMINI_GRADING_FALLBACK_MODEL = "gemini-3.8-flash";

/**
 * جيميناي ٤ بيحسب التفكير من حد الإخراج. ١٢٠٠ كانت بتقطع الجيسون
 * لما التفكير ياكل الميزانية. ٤٠٩٦ تكفي درجة وملاحظة لعدة أسئلة
 * مع تفكير low.
 */
export const GRADING_MAX_TOKENS = 4096;

/**
 * مهلة نداء التصحيح كله، مش كل محاولة جواه.
 * فلاش ٣٫٨ على تفكير low بياخد أكتر من ٢٠ ثانية عشان يخلّص
 * التفكير وJSON لثلاث أو أربع مقالات، والـ Abort كان بيقفل
 * الطلب قبل الرد. ٥٠ ثانية تسيب حوالي ١٠ ثواني لاستعلامات
 * القاعدة والحفظ جوه maxDuration = ٦٠. الدفعة لسه تسليم
 * بتسليم من المتصفح، فالمهلة دي مش بتجمع المنتظرين.
 */
export const GRADING_CALL_TIMEOUT_MS = 50_000;

/**
 * أقل من ثانية ما تكفي نداء جديد. المحاولة التانية (رد ناقص)
 * تاخد الباقي من نفس المهلة، مش ٥٠ ثانية جديدة تتجاوز حد الدالة.
 */
export function nextGradingTimeoutMs(deadline: number, now = Date.now()): number | null {
  const remaining = deadline - now;
  if (remaining < 1_000) return null;
  return remaining;
}

/** لوج فشل من غير مفتاح ومن غير جسم الطلب أو الرد. يظهر في Runtime Logs. */
export function logGradingFailure(info: {
  model: string;
  status: number | null;
  reason: ChatFailureReason;
  elapsedMs: number;
}): void {
  const model = info.model.replace(/[\r\n]/g, "").slice(0, 80);
  const status = info.status == null ? "none" : String(info.status);
  const elapsed = Math.max(0, Math.round(info.elapsedMs));
  console.warn(`[ai-grade] model=${model} status=${status} reason=${info.reason} elapsed_ms=${elapsed}`);
}

const REASONING_LEVELS = new Set(["none", "minimal", "low", "medium", "high", "xhigh"]);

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

export type ChatFailureReason =
  | "timeout"
  | "rate_limit"
  | "model_not_found"
  | "auth"
  | "bad_request"
  | "empty"
  | "invalid_json"
  | "http";

export interface ChatFailure {
  ok: false;
  reason: ChatFailureReason;
  status: number | null;
}

export interface ChatSuccess {
  ok: true;
  content: string;
  model: string;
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

/** موديل التصحيح، ثم موديل الشات المشترك لو الأول فاضي. الاسم من البيئة بس. */
export function resolveGradingModel(
  gradingModel: string | undefined,
  sharedModel: string | undefined,
): string | null {
  const specific = gradingModel?.trim();
  if (specific) return specific;
  const shared = sharedModel?.trim();
  return shared || null;
}

/**
 * عمق تفكير التصحيح. القيمة الفاضية ترجع لإعداد الشات المشترك،
 * عشان الاثنين يقدروا يختلفوا.
 */
export function resolveGradingReasoningInput(
  gradingEffort: string | undefined,
  sharedEffort: string | undefined,
): string | undefined {
  if (gradingEffort !== undefined && gradingEffort.trim() !== "") return gradingEffort;
  return sharedEffort;
}

/**
 * أقل تفكير يقبله الموديل. 2.5 يقدر يقفل التفكير بـ none.
 * فلاش ٣٫٨ وجيميناي ٤ بيرفضوا minimal و none بخطأ 400،
 * وأضحل مستوى عندهم low. إرسال minimal كان بيخلّي النداء
 * يعيد المحاولة بالوضع الافتراضي الأعمق فيتجاوز المهلة.
 */
export function defaultGeminiReasoningEffort(model: string): "none" | "minimal" | "low" {
  if (/2\.5/.test(model)) return "none";
  if (/3\.8/.test(model) || /gemini-4/i.test(model)) return "low";
  if (/gemini-3/i.test(model)) return "minimal";
  return "low";
}

export function resolveReasoningEffort(
  baseUrl: string,
  envValue: string | undefined,
  model?: string,
): string | null {
  const raw = envValue?.trim().toLowerCase();
  if (raw === "off") return null;
  if (raw && REASONING_LEVELS.has(raw)) return raw;
  if (usesGeminiEndpoint(baseUrl)) return defaultGeminiReasoningEffort(model ?? "");
  return null;
}

export function buildChatBody(config: ChatConfig, messages: ChatMessage[]): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: GRADING_MAX_TOKENS,
    response_format: { type: "json_object" },
  };
  if (config.reasoningEffort) body.reasoning_effort = config.reasoningEffort;
  return body;
}

export interface ChatAttempt {
  model: string;
  reasoningEffort: string | null;
  jsonObject: boolean;
  fallbackUsed: boolean;
}

function modelMissing(status: number, errText: string): boolean {
  if (status === 404) return true;
  if (status !== 400) return false;
  return /model/i.test(errText) && /not found|not_found|unknown|invalid model|is not supported/i.test(errText);
}

function effortAfterFallback(model: string, effort: string | null): string | null {
  const safe = defaultGeminiReasoningEffort(model);
  if (effort === "none" || effort === "minimal") return safe === "none" ? "none" : "low";
  if (effort === "xhigh" && !/gemini-4/i.test(model)) return "low";
  return effort ?? safe;
}

/**
 * طلب واحد اترفض. نرجّع شكل النداء التالي، أو null لو مفيش إصلاح
 * آمن من غير ما نعيد نفس الطلب.
 */
export function recoverChatAttempt(
  current: ChatAttempt,
  status: number,
  errText: string,
  fallbackModel: string,
): ChatAttempt | null {
  const reasoningRejected =
    status === 400 &&
    Boolean(current.reasoningEffort) &&
    /reasoning[_ ]effort|thinking(?:[_ ]?(?:level|budget|config))?|cannot be (?:turned off|disabled)/i.test(errText);

  if (reasoningRejected) {
    const safe = defaultGeminiReasoningEffort(current.model);
    const next = current.reasoningEffort === safe || current.reasoningEffort === "low" ? null : safe;
    if (next !== current.reasoningEffort) {
      return { ...current, reasoningEffort: next };
    }
  }

  const formatRejected =
    status === 400 &&
    current.jsonObject &&
    /response_format|response format|json mode|json_object/i.test(errText);
  if (formatRejected) return { ...current, jsonObject: false };

  const fallback = fallbackModel.trim();
  if (modelMissing(status, errText) && !current.fallbackUsed && fallback && fallback !== current.model) {
    return {
      model: fallback,
      reasoningEffort: effortAfterFallback(fallback, current.reasoningEffort),
      jsonObject: current.jsonObject,
      fallbackUsed: true,
    };
  }

  return null;
}

/**
 * انتظار 429. null يعني الميزانية خلصت وما نستناش.
 * السقف ٨ ثواني عشان مهلة الدالة ما تتأكلش في النوم.
 */
export function rateLimitWaitMs(
  retryAfter: string | null,
  remainingMs: number,
  nowMs = Date.now(),
): number | null {
  if (remainingMs < 3_000) return null;
  let wait = 4_000;
  const raw = retryAfter?.trim() ?? "";
  if (raw) {
    const seconds = Number(raw);
    if (Number.isFinite(seconds)) wait = seconds * 1000;
    else {
      const when = Date.parse(raw);
      if (Number.isFinite(when)) wait = when - nowMs;
    }
  }
  if (!Number.isFinite(wait)) return null;
  wait = Math.min(8_000, Math.max(1_000, wait));
  if (wait + 2_000 > remainingMs) return null;
  return wait;
}

export function gradingFailureMessage(failure: {
  reason: ChatFailureReason;
  status: number | null;
}): string {
  switch (failure.reason) {
    case "timeout":
      return "الطلب اتأخر واتقفل قبل ما الرد يوصل. إجابة الطالب محفوظة، وجرّب تاني.";
    case "rate_limit":
      return "الخدمة وصلت لحد الطلبات المجاني (429). استنى دقيقة وجرّب تاني. إجابة الطالب محفوظة.";
    case "model_not_found":
      return "اسم الموديل في إعدادات السيرفر مش موجود على المفتاح ده (404). غيّره لموديل شغال. إجابة الطالب محفوظة.";
    case "auth":
      return `المفتاح اترفض${failure.status ? ` (${failure.status})` : ""}. راجع مفتاح الخدمة. إجابة الطالب محفوظة.`;
    case "bad_request":
      return "الخدمة رفضت شكل الطلب (400). إجابة الطالب محفوظة، وجرّب تاني.";
    case "empty":
      return "الخدمة ردّت فاضي. إجابة الطالب محفوظة، وجرّب تاني.";
    case "invalid_json":
      return "الرد مش درجة مفهومة. إجابة الطالب محفوظة، وجرّب تاني.";
    default:
      return failure.status
        ? `خدمة الذكاء الاصطناعي ردّت بخطأ (${failure.status}). إجابة الطالب محفوظة، وجرّب تاني.`
        : "خدمة الذكاء الاصطناعي ما ردّتش. إجابة الطالب محفوظة، وجرّب تاني.";
  }
}

function classifyStatus(status: number): ChatFailureReason {
  if (status === 429) return "rate_limit";
  if (status === 404) return "model_not_found";
  if (status === 401 || status === 403) return "auth";
  if (status === 400) return "bad_request";
  if (status === 408 || status === 504 || status === 524) return "timeout";
  return "http";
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

function choiceText(message: unknown): string {
  if (!message || typeof message !== "object") return "";
  const row = message as { content?: unknown; reasoning_content?: unknown; reasoning?: unknown };
  const content = messageText(row.content);
  if (content.trim()) return content;
  const reasoning = messageText(row.reasoning_content ?? row.reasoning);
  return reasoning.includes("{") ? reasoning : "";
}

/**
 * فلاش ٣٫٨ أضحل تفكير يقبله هو low: minimal و none بيرجعوا 400،
 * وحذف reasoning_effort يرجّع الافتراضي medium فيكون أبطأ.
 * max_tokens سقف مش هدف — التفكير بيتخصم منه، و١٢٠٠ كانت بتقطع الجيسون.
 * response_format بيفرض درجة تتقرأ. الحرارة متجاهَلة على ٣٫٨ ومفيدة عند مزود تاني.
 */
function requestBody(attempt: ChatAttempt, messages: ChatMessage[]): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: attempt.model,
    messages,
    temperature: 0.2,
    max_tokens: GRADING_MAX_TOKENS,
  };
  if (attempt.jsonObject) body.response_format = { type: "json_object" };
  if (attempt.reasoningEffort) body.reasoning_effort = attempt.reasoningEffort;
  return body;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function postChatCompletion(
  config: ChatConfig,
  messages: ChatMessage[],
  opts: {
    timeoutMs: number;
    fallbackModel?: string | null;
    fetchImpl?: typeof fetch;
    sleepImpl?: (ms: number) => Promise<void>;
  },
): Promise<ChatSuccess | ChatFailure> {
  const fallback =
    opts.fallbackModel === undefined ? GEMINI_GRADING_FALLBACK_MODEL : (opts.fallbackModel ?? "");
  const doFetch = opts.fetchImpl ?? fetch;
  const doSleep = opts.sleepImpl ?? sleep;
  const url = chatCompletionsUrl(config.baseUrl);
  const deadline = Date.now() + opts.timeoutMs;
  let attempt: ChatAttempt = {
    model: config.model,
    reasoningEffort: config.reasoningEffort,
    jsonObject: true,
    fallbackUsed: false,
  };
  let rateLimitRetried = false;
  let transientRetried = false;
  let lastStatus: number | null = null;
  const startedAt = Date.now();
  const fail = (reason: ChatFailureReason, status: number | null): ChatFailure => {
    logGradingFailure({
      model: attempt.model,
      status,
      reason,
      elapsedMs: Date.now() - startedAt,
    });
    return { ok: false, reason, status };
  };

  for (let round = 0; round < 5; round += 1) {
    const remaining = nextGradingTimeoutMs(deadline);
    if (remaining === null) return fail("timeout", lastStatus);

    let response: Response;
    try {
      response = await doFetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody(attempt, messages)),
        signal: AbortSignal.timeout(remaining),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "TimeoutError" || name === "AbortError") {
        return fail("timeout", lastStatus);
      }
      return fail("http", null);
    }

    lastStatus = response.status;
    if (response.ok) {
      const json = (await response.json().catch(() => null)) as {
        choices?: { message?: unknown }[];
      } | null;
      const content = choiceText(json?.choices?.[0]?.message);
      if (!content.trim()) return fail("empty", response.status);
      return { ok: true, content, model: attempt.model };
    }

    const errText = (await response.text().catch(() => "")).slice(0, 1_500);
    const recovered = recoverChatAttempt(attempt, response.status, errText, fallback);
    if (recovered) {
      attempt = recovered;
      continue;
    }

    if (response.status === 429 && !rateLimitRetried) {
      const wait = rateLimitWaitMs(response.headers.get("retry-after"), deadline - Date.now());
      if (wait !== null) {
        rateLimitRetried = true;
        await doSleep(wait);
        continue;
      }
    }

    if ((response.status === 502 || response.status === 503) && !transientRetried && deadline - Date.now() > 3_000) {
      transientRetried = true;
      await doSleep(400);
      continue;
    }

    return fail(classifyStatus(response.status), response.status);
  }

  return fail(lastStatus ? classifyStatus(lastStatus) : "http", lastStatus);
}
