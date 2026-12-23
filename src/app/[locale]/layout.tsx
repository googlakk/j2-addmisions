import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../fonts.css";
import "../globals.css";
import { isSiteLocale, siteLocales } from "@/lib/i18n";
import { SITE_URL } from "@/site/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "GPI · Global Pathway Institute", template: "%s · GPI" },
  description: "Your Future. Beyond Borders.",
  applicationName: "GPI",
  appleWebApp: { title: "GPI" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0010f5" };

export function generateStaticParams() {
  return siteLocales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isSiteLocale(locale)) notFound();
  return (
    <html lang={locale} className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
