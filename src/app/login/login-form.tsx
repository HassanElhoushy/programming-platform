"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signInAction, type FormState } from "@/app/actions/auth";
import { FormError } from "@/components/ui/primitives";

const INITIAL: FormState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, INITIAL);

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
          className="input text-right"
          placeholder="name@example.com"
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <label className="label mb-0" htmlFor="password">
            كلمة المرور
          </label>
          <Link
            href="/forgot-password"
            className="shrink-0 text-xs font-medium text-accent underline-offset-4 hover:underline"
          >
            نسيت كلمة السر
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="input"
        />
      </div>

      <FormError>{state.error}</FormError>

      <button type="submit" className="btn btn-primary mt-1" disabled={pending}>
        {pending ? "جارٍ الدخول…" : "تسجيل الدخول"}
      </button>
    </form>
  );
}
