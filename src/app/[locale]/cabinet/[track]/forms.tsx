"use client";

import { useActionState } from "react";
import { freeCodeAction, payAction, startTestAction, type PayState, type StartState } from "@/lib/actions/participant";
import { Button, inputClass } from "@/components/ui";
import type { Track } from "@/lib/tracks";

const errText = (map: Record<string, string>, code?: string) => (code ? map[code] ?? code : null);

export function PayButton({ locale, track, label, errors }: { locale: string; track: Track; label: string; errors: Record<string, string> }) {
  const [state, action, pending] = useActionState<PayState, FormData>(payAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="track" value={track} />
      <Button variant="accent" disabled={pending} className="min-h-14 w-full text-lg">{label}</Button>
      {state.error && <p className="text-sm font-medium text-bad">{errText(errors, state.error)}</p>}
    </form>
  );
}

export function FreeCodeForm({ locale, t, errors }: { locale: string; t: { freeCode: string; apply: string }; errors: Record<string, string> }) {
  const [state, action, pending] = useActionState<PayState, FormData>(freeCodeAction, {});
  return (
    <details className="group">
      <summary className="cursor-pointer text-sm font-semibold text-blue">{t.freeCode}</summary>
      <form action={action} className="mt-3 flex gap-2">
        <input type="hidden" name="locale" value={locale} />
        <input name="code" className={inputClass} autoCapitalize="characters" aria-label={t.freeCode} />
        <Button variant="ghost" disabled={pending}>{t.apply}</Button>
      </form>
      {state.error && <p className="mt-2 text-sm font-medium text-bad">{errText(errors, state.error)}</p>}
    </details>
  );
}

export function StartTest({ locale, kind, label, variant, disabled, errors }: { locale: string; kind: "main" | "practice"; label: string; variant: "primary" | "ghost" | "accent"; disabled?: boolean; errors: Record<string, string> }) {
  const [state, action, pending] = useActionState<StartState, FormData>(startTestAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <Button variant={variant} disabled={pending || disabled} className="w-full">{label}</Button>
      {state.error && <p className="text-sm font-medium text-bad">{errText(errors, state.error)}</p>}
    </form>
  );
}
