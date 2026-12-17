import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
import "@/site/gpi.css";
import { GpiMark } from "@/components/gpi/logo";

export const metadata: Metadata = {
  title: "404 · GPI · Global Pathway Institute",
  robots: { index: false },
};

const LINES = [
  {
    lang: "en",
    t: "Page not found",
    d: "This page does not exist or has moved.",
    a: "Go to the home page",
  },
  {
    lang: "ru",
    t: "Страница не найдена",
    d: "Такой страницы нет или она переехала.",
    a: "На главную",
  },
  {
    lang: "ky",
    t: "Барак табылган жок",
    d: "Мындай барак жок же башка дарекке көчкөн.",
    a: "Башкы бетке",
  },
];

/** One 404 for every unmatched address. The language is unknown here, so it speaks all three. */
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <div className="gpi">
          <div
            className="grad"
            style={{
              minHeight: "100dvh",
              display: "grid",
              alignContent: "center",
              padding: "48px max(5vw,16px)",
            }}
          >
            <div className="w" style={{ width: "100%" }}>
              <a
                href="/"
                aria-label="GPI"
                style={{ display: "inline-block", width: 120 }}
              >
                <GpiMark />
              </a>
              <p
                style={{
                  font: "800 clamp(72px,14vw,160px)/1 var(--head)",
                  margin: "28px 0 8px",
                }}
              >
                404
              </p>
              <div
                style={{
                  display: "grid",
                  gap: 24,
                  gridTemplateColumns:
                    "repeat(auto-fit,minmax(min(100%,260px),1fr))",
                  marginTop: 16,
                }}
              >
                {LINES.map((l) => (
                  <div key={l.lang} lang={l.lang}>
                    <h1 style={{ fontSize: 26, fontWeight: 800 }}>{l.t}</h1>
                    <p style={{ color: "#E6EEFF", margin: "8px 0 16px" }}>
                      {l.d}
                    </p>
                    <a className="btn l" href={`/${l.lang}`}>
                      {l.a}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
