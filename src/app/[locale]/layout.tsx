import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Onest } from "next/font/google";
import "../globals.css";
import { isLocale, locales } from "@/lib/i18n";

const onest = Onest({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-onest", display: "swap" });

export const metadata: Metadata = {
  title: "J2 · Набор 2027",
  description: "Онлайн-тест первого тура набора в колледж 21.02.2027",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f3bff" };

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} className={`${onest.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
