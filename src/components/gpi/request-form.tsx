"use client";

import { useActionState, useEffect, useState } from "react";
import { submitLead, type LeadState } from "@/lib/actions/leads";
import type { SiteDict } from "@/site/content";
import { whatsappLink, instagramLink, type PublicContacts } from "@/site/contacts";

type Kind = "student" | "partner";
const HASH: Record<string, Kind> = { "#consultation": "student", "#partnership": "partner" };

/** Consultation / partnership request. Buttons elsewhere on the page link to #consultation or #partnership to pick the tab. */
export function RequestForm({ locale, t, contacts }: { locale: string; t: SiteDict; contacts: PublicContacts }) {
  const [kind, setKind] = useState<Kind>("student");
  const [state, run, pending] = useActionState<LeadState, FormData>(submitLead, {});
  const [formKey, setFormKey] = useState(0);
  // The success card shows for the latest successful send until "send another" dismisses it.
  const [dismissed, setDismissed] = useState<LeadState | null>(null);
  const done = !!state.ok && dismissed !== state;

  useEffect(() => {
    const sync = () => {
      const k = HASH[window.location.hash];
      if (k) setKind(k);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const err = (k: string) => {
    const key = state.errors?.[k] as keyof SiteDict | undefined;
    return key ? <span className="err">{String(t[key])}</span> : null;
  };

  if (done) {
    const wa = whatsappLink(contacts.whatsapp, t.waText);
    const ig = instagramLink(contacts.instagram);
    return (
      <div className="formcard done" role="status">
        <h3>{t.okT}</h3>
        {(wa || ig) && <p>{t.okD}</p>}
        <div className="cta" style={{ marginTop: wa || ig ? 0 : 22 }}>
          {wa && (
            <a className="btn o" href={wa} target="_blank" rel="noopener">
              {t.wa}
            </a>
          )}
          {ig && (
            <a className="btn d" href={ig} target="_blank" rel="noopener">
              {t.ig}
            </a>
          )}
          <button
            type="button"
            className="btn d"
            onClick={() => {
              setDismissed(state);
              setFormKey((n) => n + 1);
            }}
          >
            {t.again}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form key={formKey} action={run} className="formcard" noValidate>
      <div className="tabs" role="group">
        <button type="button" aria-pressed={kind === "student"} onClick={() => setKind("student")}>
          {t.tabS}
        </button>
        <button type="button" aria-pressed={kind === "partner"} onClick={() => setKind("partner")}>
          {t.tabP}
        </button>
      </div>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={locale} />
      <div className="hp" aria-hidden>
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.formError && <p className="formerr">{String(t[state.formError as keyof SiteDict])}</p>}
      <div className="field">
        <label htmlFor="lead-name">{t.name}</label>
        <input id="lead-name" name="name" autoComplete="name" required aria-invalid={!!state.errors?.name} />
        {err("name")}
      </div>
      {kind === "partner" && (
        <div className="field">
          <label htmlFor="lead-org">{t.org}</label>
          <input id="lead-org" name="organisation" autoComplete="organization" aria-invalid={!!state.errors?.organisation} />
          {err("organisation")}
        </div>
      )}
      <div className="two">
        <div className="field">
          <label htmlFor="lead-phone">{t.phone}</label>
          <input id="lead-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={!!state.errors?.phone} />
          {err("phone")}
        </div>
        <div className="field">
          <label htmlFor="lead-email">{t.email}</label>
          <input id="lead-email" name="email" type="email" inputMode="email" autoComplete="email" aria-invalid={!!state.errors?.email} />
          {err("email")}
        </div>
      </div>
      <div className="field">
        <label htmlFor="lead-msg">{t.msg}</label>
        <textarea id="lead-msg" name="message" />
      </div>
      <button className="btn o" disabled={pending}>
        {pending ? t.sending : t.send}
      </button>
    </form>
  );
}
