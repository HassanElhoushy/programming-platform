import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { canUseStudyAssistant } from "@/lib/study/access";
import { studyAssistantConfigured, studySettings } from "@/lib/study/config";
import { studyCopy, type StudyCopy } from "@/lib/study/copy";
import { groundLessons } from "@/lib/study/grounding";
import { redactedForModel } from "@/lib/study/guard";
import { USER_MESSAGE_MAX } from "@/lib/study/limits";
import { buildChatMessages } from "@/lib/study/prompt";
import {
  buildChatRequest,
  chunkHasError,
  deltaText,
  parseSseData,
} from "@/lib/study/provider";
import { loadProtectedStems } from "@/lib/study/stems";
import {
  appendMessage,
  countToday,
  ensureConversation,
  listMessages,
  releaseMessage,
  type StudyRpcCode,
} from "@/lib/study/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { UiLocale } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SAVED_MAX = 8000;

function json(status: number, error: string, remaining?: number) {
  return NextResponse.json(
    remaining == null ? { error } : { error, remaining },
    { status },
  );
}

function sseResponse(events: unknown[]) {
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

function rpcStatus(code: StudyRpcCode): number {
  if (code === "DAILY_LIMIT") return 429;
  if (code === "NO_LESSON") return 404;
  if (code === "NOT_ACTIVE") return 403;
  return 400;
}

function rpcCopy(code: StudyRpcCode, copy: StudyCopy): string {
  if (code === "DAILY_LIMIT") return copy.daily;
  if (code === "NOT_ACTIVE") return copy.pending;
  if (code === "NO_LESSON") return copy.notFound;
  return copy.failed;
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  const locale: UiLocale = session?.profile.track === "en" ? "en" : "ar";
  const copy = studyCopy(locale);

  if (!session) return json(401, copy.pending);
  if (!canUseStudyAssistant(session.profile, studyAssistantConfigured())) {
    if (session.profile.role === "student" && session.profile.status !== "active") {
      return json(403, copy.pending);
    }
    return json(404, copy.unavailable);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json(400, copy.writeFirst);
  }

  const message = readMessage(payload);
  if (message == null) return json(400, copy.writeFirst);
  const trimmed = message.trim();
  if (!trimmed) return json(400, copy.writeFirst);
  if (trimmed.length > USER_MESSAGE_MAX) return json(400, copy.tooLong);

  const lessonId = readLessonId(payload);
  if (lessonId === "bad") return json(400, copy.notFound);

  const settings = studySettings();
  const supabase = await createClient();
  const admin = createAdminClient();

  const conversation = await ensureConversation(admin, session.id, lessonId);
  if ("error" in conversation) {
    return json(rpcStatus(conversation.error), rpcCopy(conversation.error, copy));
  }

  const [grounded, stems, prior] = await Promise.all([
    groundLessons({
      supabase,
      admin,
      lessonId,
      question: trimmed,
      locale,
    }),
    loadProtectedStems(supabase),
    listMessages(supabase, conversation.id, settings.history),
  ]);

  const history = (prior ?? []).map((row) => {
    if (row.speaker !== "user") {
      return { role: "assistant" as const, content: row.body };
    }
    return {
      role: "user" as const,
      content: redactedForModel(row.body, stems, locale).text,
    };
  });

  const userForModel = redactedForModel(trimmed, stems, locale).text;
  const reserved = await appendMessage(admin, {
    studentId: session.id,
    conversationId: conversation.id,
    speaker: "user",
    body: trimmed,
    dailyLimit: settings.dailyLimit,
  });

  if ("error" in reserved) {
    const remaining = reserved.error === "DAILY_LIMIT" ? 0 : undefined;
    return json(rpcStatus(reserved.error), rpcCopy(reserved.error, copy), remaining);
  }

  const messages = buildChatMessages({
    locale,
    context: grounded.context,
    hasBody: grounded.hasBody,
    history,
    userContent: userForModel,
    historyLimit: settings.history,
  });

  const upstreamReq = buildChatRequest({
    baseUrl: settings.baseUrl,
    model: settings.model,
    apiKey: settings.apiKey,
    messages,
    maxTokens: settings.maxOutput,
    reasoningOverride: settings.reasoning,
  });

  let upstream: Response;
  try {
    upstream = await fetch(upstreamReq.url, {
      method: "POST",
      headers: upstreamReq.headers,
      body: JSON.stringify(upstreamReq.body),
      signal: AbortSignal.timeout(50_000),
    });
  } catch {
    await releaseMessage(admin, session.id, reserved.id);
    return json(502, copy.failed);
  }

  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel().catch(() => undefined);
    await releaseMessage(admin, session.id, reserved.id);
    return json(upstream.status === 429 ? 429 : 502, upstream.status === 429 ? copy.busy : copy.failed);
  }

  const upstreamType = upstream.headers.get("content-type") ?? "";
  if (upstreamType.includes("application/json")) {
    const data: unknown = await upstream.json().catch(() => null);
    const answer = deltaText(data).trim();
    if (!answer) {
      await releaseMessage(admin, session.id, reserved.id);
      return json(502, copy.failed);
    }
    const saved = await appendMessage(admin, {
      studentId: session.id,
      conversationId: conversation.id,
      speaker: "assistant",
      body: answer.slice(0, SAVED_MAX),
      dailyLimit: settings.dailyLimit,
    });
    if ("error" in saved) {
      await releaseMessage(admin, session.id, reserved.id);
      return json(502, copy.failed);
    }
    const used = await countToday(supabase, session.id);
    const remaining = Math.max(0, settings.dailyLimit - (used ?? settings.dailyLimit));
    return sseResponse([
      { delta: answer.slice(0, SAVED_MAX) },
      { done: true, remaining },
    ]);
  }

  const body = upstream.body;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      let full = "";
      let broken = false;
      const reader = body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const parsed = parseSseData(line);
            if (!parsed || parsed === "done") continue;
            if (chunkHasError(parsed)) {
              broken = true;
              break;
            }
            if (full.length >= SAVED_MAX) continue;
            const piece = deltaText(parsed).slice(0, SAVED_MAX - full.length);
            if (!piece) continue;
            full += piece;
            send({ delta: piece });
          }
          if (broken) break;
        }
      } catch {
        broken = true;
      }

      const answer = full.trim();
      if (!answer) {
        await releaseMessage(admin, session.id, reserved.id);
        send({ error: copy.failed });
        close();
        return;
      }

      const saved = await appendMessage(admin, {
        studentId: session.id,
        conversationId: conversation.id,
        speaker: "assistant",
        body: answer,
        dailyLimit: settings.dailyLimit,
      });

      if ("error" in saved) {
        send({ error: copy.failed });
        close();
        return;
      }

      const used = await countToday(supabase, session.id);
      const remaining = Math.max(0, settings.dailyLimit - (used ?? settings.dailyLimit));
      send({ done: true, remaining });
      close();

      function close() {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          /* العميل قفل التيار */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

function readMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const message = (payload as { message?: unknown }).message;
  return typeof message === "string" ? message : null;
}

function readLessonId(payload: unknown): string | null | "bad" {
  if (!payload || typeof payload !== "object") return "bad";
  const lessonId = (payload as { lessonId?: unknown }).lessonId;
  if (lessonId == null || lessonId === "") return null;
  if (typeof lessonId !== "string" || !UUID_RE.test(lessonId)) return "bad";
  return lessonId;
}
