import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Montserrat, Onest } from "next/font/google";
import "../globals.css";
import { isSiteLocale, siteLocales } from "@/lib/i18n";

const onest = Onest({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-onest", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["300", "500", "700", "800"], variable: "--font-montserrat", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "GPI · Global Pathway Institute", template: "%s · GPI" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0010f5" };

export function generateStaticParams() {
  return siteLocales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isSiteLocale(locale)) notFound();
  return (
    <html lang={locale} className={`${onest.variable} ${montserrat.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
