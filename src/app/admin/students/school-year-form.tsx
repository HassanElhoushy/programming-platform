"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { setSchoolYearEndAction } from "@/app/actions/motion-background";
import { formatDate } from "@/lib/format";

/** تاريخ واحد يقفل الباقة الأساسية عند كل الطلبة بعده. المساعد ما يشوفش النموذج. */
export function SchoolYearForm({ endsOn }: { endsOn: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(endsOn ?? "");
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = value !== (endsOn ?? "");
  const label = endsOn ? formatDate(endsOn) : null;

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await setSchoolYearEndAction(value);
      setArmed(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold text-ink-2">آخر يوم في السنة الدراسية</h2>
      <div className="card flex flex-col gap-3 px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-2">
          {label
            ? `الباقة الأساسية شغالة لغاية ${label} شامل. اليوم اللي بعده المحتوى الشامل بيقفل عند كل الطلبة، من غير ما تفعّل كل واحد من أول وجديد.`
            : "لسه متحددش. لحد ما تحط التاريخ، الباقة الأساسية مش بتقف لوحدها."}
        </p>
        <p className="text-xs leading-relaxed text-ink-3">
          الصلاحيات التفصيلية (درس لوحده) ما بتتأثرش بالتاريخ ده. المساعد يقدر يفعّل الباقة، ومش يقدر يغيّر اليوم.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            dir="ltr"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setArmed(false);
              setError(null);
            }}
            className="input w-auto"
            aria-label="آخر يوم في السنة الدراسية"
          />
          {armed ? (
            <>
              <span className="text-xs text-ink-2">
                {value
                  ? "كل اللي عليهم الباقة الأساسية هيمشوا على التاريخ ده."
                  : "من غير تاريخ الباقة مش هتقف لوحدها."}
              </span>
              <button type="button" className="btn btn-primary text-xs" onClick={save} disabled={pending}>
                {pending ? <Loader2 className="size-3 animate-spin" /> : null}
                تأكيد
              </button>
              <button
                type="button"
                className="btn btn-ghost text-xs"
                onClick={() => setArmed(false)}
                disabled={pending}
              >
                إلغاء
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-secondary text-xs"
              disabled={!dirty || pending}
              onClick={() => setArmed(true)}
            >
              احفظ التاريخ
            </button>
          )}
          {endsOn && !armed ? (
            <button
              type="button"
              className="btn btn-ghost text-xs"
              onClick={() => {
                setValue("");
                setArmed(true);
              }}
            >
              امسح التاريخ
            </button>
          ) : null}
        </div>
        {error ? <span className="badge badge-bad">{error}</span> : null}
      </div>
    </section>
  );
}
