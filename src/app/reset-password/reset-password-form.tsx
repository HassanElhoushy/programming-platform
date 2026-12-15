"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { updatePasswordAction, type FormState } from "@/app/actions/auth";
import { FormError } from "@/components/ui/primitives";

const INITIAL: FormState = {};

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, INITIAL);
  // React 19 بيصفّر الحقول غير المتحكَّم فيها بعد الإرسال، حتى لو رجع خطأ.
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <label className="label" htmlFor="password">
          كلمة السر الجديدة
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          disabled={pending}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="input disabled:opacity-60"
        />
        <p className="mt-1.5 text-xs text-ink-3">8 حروف أو أرقام على الأقل</p>
      </div>

      <div>
        <label className="label" htmlFor="confirm">
          اكتبها تاني
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          disabled={pending}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          className="input disabled:opacity-60"
        />
      </div>

      <FormError>{state.error}</FormError>

      <button type="submit" className="btn btn-primary mt-1" disabled={pending}>
        {pending ? "جارٍ الحفظ…" : "احفظ كلمة السر الجديدة"}
      </button>

      <Link
        href="/forgot-password"
        className="text-center text-xs font-medium text-accent underline-offset-4 hover:underline"
      >
        اللينك مش شغال؟ اطلب واحد جديد
      </Link>
    </form>
  );
}
