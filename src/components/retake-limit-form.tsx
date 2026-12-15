"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { setMaxExtraAttemptsAction } from "@/app/actions/retake-limit";

export function RetakeLimitForm({
  initial,
  missing,
}: {
  initial: number;
  missing: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(initial));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function save() {
    setError(null);
    setSaved(false);
    const next = Number(value);
    startTransition(async () => {
      const result = await setMaxExtraAttemptsAction(next);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="card mb-4 flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">محاولات الزيادة</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
          كل طالب بيحل مرة. الرقم ده كام مرة يقدر يعيد بعد التسليم. ٢ يعني ٣ محاولات،
          والصفر يقفل الإعادة. لو لغيت محاولة أنت، الإلغاء ده مش بيتخصم من رصيده.
        </p>
        {missing ? (
          <p className="mt-1 text-xs text-bad">
            الإعادة لسه مش متظبطة على قاعدة البيانات. شغّل ملف 37_self_retakes.sql من محرّر
            SQL، بعد ملف 36.
          </p>
        ) : null}
        {error ? <p className="mt-1 text-xs text-bad">{error}</p> : null}
        {saved ? <p className="mt-1 text-xs text-ink-3">اتحفظ.</p> : null}
      </div>
      <div className="flex shrink-0 items-end gap-2">
        <div className="w-20">
          <label className="label" htmlFor="max-extra-attempts">
            الزيادة
          </label>
          <input
            id="max-extra-attempts"
            type="number"
            min={0}
            max={30}
            inputMode="numeric"
            value={value}
            disabled={missing || pending}
            onChange={(event) => {
              setSaved(false);
              setValue(event.target.value);
            }}
            className="input tnum"
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={missing || pending}>
          {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.5} /> : null}
          حفظ
        </button>
      </div>
    </div>
  );
}
