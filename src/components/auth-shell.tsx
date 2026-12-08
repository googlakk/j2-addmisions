import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";

export function AuthShell({ locale, title, children, wide = false }: { locale: string; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex flex-1 flex-col bg-blue-soft">
      <SiteHeader locale={locale} />
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:pt-10">
        <div className={`w-full ${wide ? "max-w-[720px]" : "max-w-[440px]"} rounded-[32px] bg-white p-6 sm:p-10`}>
          <h1 className="mb-8 text-3xl font-extrabold tracking-[-0.03em] [text-wrap:balance]">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
