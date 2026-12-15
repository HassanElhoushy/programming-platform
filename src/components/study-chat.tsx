"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";

import { studyCopy } from "@/lib/study/copy";
import { USER_MESSAGE_MAX } from "@/lib/study/limits";
import type { UiLocale } from "@/lib/format";

interface ChatMessage {
  id: string;
  speaker: "user" | "assistant";
  body: string;
}

export function StudyChat({
  locale,
  lessonId,
  heading,
  messages: initialMessages,
  remaining: initialRemaining,
  limit,
}: {
  locale: UiLocale;
  lessonId: string | null;
  heading: string | null;
  messages: ChatMessage[];
  remaining: number;
  limit: number;
}) {
  const copy = studyCopy(locale);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [remaining, setRemaining] = useState(initialRemaining);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(
    initialRemaining <= 0 ? copy.daily : null,
  );
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (sending || remaining <= 0) return;
    if (!text) {
      setError(copy.writeFirst);
      return;
    }
    if (text.length > USER_MESSAGE_MAX) {
      setError(copy.tooLong);
      return;
    }

    const userId = `local-user-${Date.now()}`;
    const assistantId = `local-assistant-${Date.now()}`;
    setDraft("");
    setError(null);
    setSending(true);
    setMessages((current) => [
      ...current,
      { id: userId, speaker: "user", body: text },
      { id: assistantId, speaker: "assistant", body: "" },
    ]);

    try {
      const response = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, lessonId }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/event-stream") || !response.body) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
          remaining?: number;
        } | null;
        restore(userId, assistantId, text);
        setError(data?.error ?? copy.failed);
        if (typeof data?.remaining === "number") setRemaining(data.remaining);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawDelta = false;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload) continue;
          const event = JSON.parse(payload) as {
            delta?: string;
            done?: boolean;
            error?: string;
            remaining?: number;
          };
          if (event.delta) {
            sawDelta = true;
            const delta = event.delta;
            setMessages((current) =>
              current.map((item) =>
                item.id === assistantId ? { ...item, body: item.body + delta } : item,
              ),
            );
          }
          if (typeof event.remaining === "number") setRemaining(event.remaining);
          if (event.error) {
            if (!sawDelta) restore(userId, assistantId, text);
            setError(event.error);
          }
        }
      }
    } catch {
      restore(userId, assistantId, text);
      setError(copy.failed);
    } finally {
      setSending(false);
    }
  }

  function restore(userId: string, assistantId: string, text: string) {
    setMessages((current) =>
      current.filter((item) => item.id !== userId && item.id !== assistantId),
    );
    setDraft(text);
  }

  const blocked = remaining <= 0;

  return (
    <section className="card flex flex-col">
      {heading ? (
        <div className="border-b-[0.5px] border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">{heading}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">{copy.hint}</p>
        </div>
      ) : null}

      <div
        className="flex max-h-96 min-h-40 flex-col gap-2 overflow-y-auto px-4 py-3"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="text-sm text-ink-3">{copy.empty}</p>
        ) : (
          messages.map((item) => (
            <div
              key={item.id}
              className={
                item.speaker === "user"
                  ? "max-w-[85%] self-end whitespace-pre-wrap rounded-[10px] border-[0.5px] border-accent-line bg-accent-bg px-3 py-2 text-sm text-ink"
                  : "max-w-[85%] self-start whitespace-pre-wrap rounded-[10px] border-[0.5px] border-line px-3 py-2 text-sm text-ink"
              }
            >
              {item.body || (sending ? copy.thinking : "")}
            </div>
          ))
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={onSubmit} className="border-t-[0.5px] border-line p-3">
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor="study-question">
            {copy.placeholder}
          </label>
          <textarea
            id="study-question"
            value={draft}
            rows={2}
            maxLength={USER_MESSAGE_MAX}
            disabled={sending || blocked}
            placeholder={copy.placeholder}
            className="input min-h-11 resize-none"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            type="submit"
            className="btn btn-primary shrink-0"
            disabled={sending || blocked}
          >
            <Send className="size-4 rtl:-scale-x-100" strokeWidth={1.5} />
            {copy.send}
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-3">{copy.remaining(remaining, limit)}</p>
        {error ? (
          <p className="mt-1 text-xs text-bad" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}
