"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionState } from "@/lib/actions/admin";

/** A form bound to a server action that returns { ok } or { error }; shows the result inline. */
export function ActionForm({
  action,
  children,
  className = "",
  submit,
  locale,
  confirmText,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  submit: string;
  locale: string;
  confirmText?: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      action={run}
      className={className}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="min-h-11 rounded-full bg-blue px-5 font-semibold text-white disabled:opacity-50">
          {submit}
        </button>
        {state.ok && <span className="text-sm font-semibold text-ok" role="status">{state.ok}</span>}
        {state.error && <span className="text-sm font-semibold text-bad" role="alert">{state.error}</span>}
      </div>
    </form>
  );
}
