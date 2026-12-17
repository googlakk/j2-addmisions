"use client";

import Link from "next/link";
import { useState } from "react";
import { GpiMark } from "./logo";

type Props = {
  locale: string;
  links: { href: string; label: string }[];
  cta: { href: string; label: string };
  labels: { menu: string; lang: string };
};

const LANGS = [
  { code: "en", label: "EN" },
  { code: "ru", label: "RU" },
  { code: "ky", label: "KG" },
] as const;

function LangLinks({ locale, label, className }: { locale: string; label: string; className: string }) {
  return (
    <div className={`lang ${className}`} role="group" aria-label={label}>
      {LANGS.map((l) => (
        <Link
          key={l.code}
          href={`/${l.code}`}
          hrefLang={l.code}
          aria-current={l.code === locale ? "true" : undefined}
          onClick={() => {
            document.cookie = `j2lang=${l.code};path=/;max-age=31536000;samesite=lax`;
          }}
        >
          {l.label}
        </Link>
      ))}
    </div>
  );
}

/** Sticky top bar. On phones the links and the language switcher live inside the burger menu. */
export function GpiNav({ locale, links, cta, labels }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <nav className="nav">
      <div className="w">
        <Link className="brand" href={`/${locale}`} aria-label="GPI · Global Pathway Institute">
          <GpiMark />
          <span>Global Pathway Institute</span>
        </Link>
        <div className={`links${open ? " on" : ""}`} id="gpi-links" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
          {links.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
          <LangLinks locale={locale} label={labels.lang} className="lm" />
        </div>
        <LangLinks locale={locale} label={labels.lang} className="ld" />
        <a className="btn o" href={cta.href}>
          {cta.label}
        </a>
        <button className="menu" aria-label={labels.menu} aria-expanded={open} aria-controls="gpi-links" onClick={() => setOpen((v) => !v)}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden>
            {open ? (
              <path d="M6 6l12 12M18 6 6 18" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M3 7h18M3 12h18M3 17h18" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>
    </nav>
  );
}
