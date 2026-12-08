"use client";

import { useActionState, useEffect, useState } from "react";
import { confirmCode, requestCode, type AuthState } from "@/lib/actions/auth";
import { Button, Field, inputClass } from "@/components/ui";
import type { Dict } from "@/lib/i18n";
import { fmt } from "@/lib/i18n/fmt";

export function LoginForm({ t, locale, next }: { t: Dict["auth"]; locale: string; next?: string }) {
  const [sendState, send, sending] = useActionState<AuthState, FormData>(requestCode, { step: "phone" });
  const [codeState, confirm, confirming] = useActionState<AuthState, FormData>(confirmCode, { step: "phone" });
  const state: AuthState = codeState.step === "code" && codeState.error ? codeState : sendState;
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (state.retryAfter) setLeft(state.retryAfter);
  }, [state]);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  const err = (code?: string) =>
    code ? fmt((t.errors as Record<string, string>)[code] ?? code, { s: left }) : undefined;

  if (state.step === "phone") {
    return (
      <form action={send} className="flex flex-col gap-5" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <Field label={t.phone} hint={t.phoneHint} error={err(state.error)}>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required className={inputClass} aria-invalid={!!state.error} placeholder="0700 123 456" />
        </Field>
        <Button disabled={sending}>{t.sendCode}</Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <form action={confirm} className="flex flex-col gap-5" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="phone" value={state.phone} />
        {next && <input type="hidden" name="next" value={next} />}
        <p className="text-muted">{state.phone}</p>
        <Field label={t.code} error={err(state.error)}>
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            className={`${inputClass} text-center text-2xl tracking-[0.4em]`}
            aria-invalid={!!state.error}
          />
        </Field>
        {state.devCode && <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange">{fmt(t.devCode, { code: state.devCode })}</p>}
        <Button disabled={confirming}>{t.verify}</Button>
      </form>
      <form action={send}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="phone" value={state.phone} />
        <button disabled={left > 0 || sending} className="text-sm font-semibold text-blue disabled:text-muted">
          {left > 0 ? fmt(t.resendIn, { s: left }) : t.resend}
        </button>
      </form>
    </div>
  );
}
