"use client";

import { useActionState, useState } from "react";

import { requestPasswordResetAction, type FormState } from "@/app/actions/auth";
import { FormError } from "@/components/ui/primitives";

const INITIAL: FormState = {};

const LINK_DEAD = "الرابط خلّص أو اتستخدم قبل كده. اطلب واحد جديد.";

export function ForgotPasswordForm({ linkExpired }: { linkExpired: boolean }) {
  const [state, action, pending] = useActionState(requestPasswordResetAction, INITIAL);
  // النموذج بيتصفّر بعد النجاح في React 19. الإيميل يفضل عشان يقدر يبعت تاني من غير ما يكتبه من الأول.
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <label className="label" htmlFor="email">
          البريد الإلكتروني
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
          required
          disabled={pending}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="input text-right disabled:opacity-60"
          placeholder="name@example.com"
        />
        <p className="mt-1.5 text-xs text-ink-3">نفس الإيميل اللي كتبته وأنت بتعمل الحساب</p>
      </div>

      {state.message ? (
        <p role="status" className="text-sm leading-relaxed text-ink-2">
          {state.message}
        </p>
      ) : null}

      <FormError>{state.error ?? (linkExpired && !state.message ? LINK_DEAD : undefined)}</FormError>

      <button type="submit" className="btn btn-primary mt-1" disabled={pending}>
        {pending ? "جارٍ الإرسال…" : "ابعت اللينك"}
      </button>
    </form>
  );
}
