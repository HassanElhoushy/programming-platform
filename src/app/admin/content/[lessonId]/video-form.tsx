"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play, Trash2 } from "lucide-react";

import { setLessonVideoAction } from "@/app/actions/admin-content";

export function LessonVideoForm({
  lessonId,
  videoUrl,
}: {
  lessonId: string;
  videoUrl: string | null;
}) {
  const router = useRouter();
  const [url, setUrl] = useState(videoUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string) {
    setError(null);
    setBusy(true);
    try {
      const result = await setLessonVideoAction(lessonId, next);
      if (result.error) {
        setError(result.error);
        return;
      }
      setUrl(next.trim());
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex flex-col gap-3 px-4 py-4">
      <div>
        <label className="label" htmlFor="lesson-video">
          لينك فيديو الدرس
        </label>
        <input
          id="lesson-video"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="input"
          placeholder="https://www.youtube.com/watch?v=…"
          dir="ltr"
        />
        <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
          الطلبة اللي الدرس مفتوح لهم هيشوفوا الفيديو في صفحة الدرس.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void save(url)}
          disabled={busy || url.trim() === (videoUrl ?? "")}
        >
          {busy ? <Loader2 className="size-4 animate-spin" strokeWidth={1.5} /> : <Play className="size-4" strokeWidth={1.5} />}
          {videoUrl ? "تحديث اللينك" : "حفظ اللينك"}
        </button>
        {videoUrl ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void save("")}
            disabled={busy}
          >
            <Trash2 className="size-4" strokeWidth={1.5} />
            شيل الفيديو
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="badge badge-bad w-full justify-start px-3 py-2">{error}</p>
      ) : null}
    </div>
  );
}
