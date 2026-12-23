import type { Metadata } from "next";
import "@/site/gpi.css";
import { siteDict } from "@/site/content";
import { isSiteLocale, siteLocales, type SiteLocale } from "@/lib/i18n";
import { getSetting } from "@/lib/settings";
import { mailLink, whatsappLink, instagramLink } from "@/site/contacts";
import { SITE_URL, OG_LOCALE, languageAlternates } from "@/site/seo";
import { GpiNav } from "@/components/gpi/nav";
import { ChevronPattern, Chevron, GpiMark } from "@/components/gpi/logo";
import { RequestForm } from "@/components/gpi/request-form";

/** Rendered per request: contacts come from the database, which is not reachable while the image builds. */
export const dynamic = "force-dynamic";

const pick = (l: string): SiteLocale => (isSiteLocale(l) ? l : "en");

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = pick((await params).locale);
  const t = siteDict[locale];
  const title = `GPI — Global Pathway Institute · ${t.h1}`;
  const image = {
    url: `${SITE_URL}/og/gpi-${locale}.jpg?v=2`,
    width: 1200,
    height: 630,
    alt: `GPI · Global Pathway Institute — ${t.h1}`,
  };
  return {
    title: { absolute: title },
    description: t.lead,
    alternates: {
      canonical: `${SITE_URL}/${locale}`,
      languages: languageAlternates(),
    },
    openGraph: {
      type: "website",
      url: `${SITE_URL}/${locale}`,
      siteName: "GPI · Global Pathway Institute",
      title,
      description: t.lead,
      locale: OG_LOCALE[locale],
      alternateLocale: siteLocales
        .filter((l) => l !== locale)
        .map((l) => OG_LOCALE[l]),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: t.lead,
      images: [image.url],
    },
    robots: { index: true, follow: true },
  };
}

/** schema.org description for search engines: who GPI is and how to reach it. Only confirmed facts. */
function jsonLd(
  locale: SiteLocale,
  contacts: { whatsapp: string; email: string; instagram: string },
) {
  const t = siteDict[locale];
  const ig = instagramLink(contacts.instagram);
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "GPI · Global Pathway Institute",
      url: SITE_URL,
      inLanguage: ["en", "ru", "ky"],
      publisher: { "@id": `${SITE_URL}/#org` },
    },
    {
      "@context": "https://schema.org",
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#org`,
      name: "Global Pathway Institute",
      alternateName: "GPI",
      url: `${SITE_URL}/${locale}`,
      logo: `${SITE_URL}/icon-512.png`,
      image: `${SITE_URL}/og/gpi-${locale}.jpg`,
      slogan: "Your Future. Beyond Borders.",
      description: t.lead,
      address: {
        "@type": "PostalAddress",
        addressLocality: "Bishkek",
        addressCountry: "KG",
      },
      ...(contacts.email ? { email: contacts.email } : {}),
      ...(contacts.whatsapp
        ? { telephone: contacts.whatsapp.replace(/\s+/g, " ") }
        : {}),
      ...(ig ? { sameAs: [ig] } : {}),
      areaServed: ["Kyrgyzstan", "Central Asia"],
    },
  ];
}

const ArrowUpRight = () => (
  <svg className="arr" viewBox="0 0 14 14" aria-hidden>
    <path
      d="M1 13 13 1M4 1h9v9"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
    />
  </svg>
);

const ARROW = "M60 270 L180 150 H410 V380 L290 500 V270 Z";
const FLY = [
  { delay: "0s", s: 1.7, c: "#00F2FF" },
  { delay: "-0.8s", s: 1.1, c: "#fff" },
  { delay: "-1.6s", s: 1.4, c: "#9BFBFF" },
  { delay: "-2.4s", s: 1, c: "#fff" },
];

const CHIPS = [
  { style: { left: "2%", top: "8%" }, delay: "0s" },
  { style: { right: 0, top: "2%" }, delay: "-2s" },
  { style: { left: 0, top: "40%" }, delay: "-4s" },
  { style: { right: "4%", bottom: "14%" }, delay: "-1s" },
];

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = pick((await params).locale);
  const t = siteDict[locale];
  const contacts = await getSetting("site_contacts").catch(() => ({
    whatsapp: "",
    email: "",
    instagram: "",
  }));
  const wa = whatsappLink(contacts.whatsapp);
  const mail = mailLink(contacts.email);
  const ig = instagramLink(contacts.instagram);

  return (
    <div className="gpi flex-1">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd(locale, contacts)).replace(
            /</g,
            "\\u003c",
          ),
        }}
      />
      <GpiNav
        locale={locale}
        links={[
          { href: "#programmes", label: t.n1 },
          { href: "#services", label: t.n2 },
          { href: "#partners", label: t.n3 },
          { href: "#about", label: t.n4 },
          { href: "#contact", label: t.n5 },
        ]}
        cta={{ href: "#consultation", label: t.c2 }}
        labels={{ menu: t.menu, lang: t.lang }}
      />

      <header className="band grad hero" id="top">
        <ChevronPattern seed={1} />
        <div className="w">
          <div>
            <p className="name">Global Pathway Institute</p>
            <h1>{t.h1}</h1>
            <p className="lead">{t.lead}</p>
            <div className="cta">
              <a className="btn o" href="#programmes">
                <span>{t.c1}</span>
                <ArrowUpRight />
              </a>
              <a className="btn l" href="#consultation">
                {t.c2}
              </a>
              <a className="tx" href="#partners">
                {t.c3}
              </a>
            </div>
          </div>
          <div className="art" aria-hidden>
            <svg viewBox="0 0 500 500">
              <defs>
                <linearGradient id="g1" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0" stopColor="#00F2FF" />
                  <stop offset="1" stopColor="#9BFBFF" />
                </linearGradient>
                <linearGradient id="g2" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0" stopColor="#fff" stopOpacity=".05" />
                  <stop offset="1" stopColor="#fff" stopOpacity=".35" />
                </linearGradient>
                <linearGradient id="g3" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0" stopColor="#00F2FF" stopOpacity="0" />
                  <stop offset="1" stopColor="#00F2FF" />
                </linearGradient>
              </defs>
              <circle
                cx="250"
                cy="250"
                r="230"
                fill="none"
                stroke="rgba(255,255,255,.18)"
              />
              <circle
                cx="250"
                cy="250"
                r="160"
                fill="none"
                stroke="rgba(255,255,255,.12)"
              />
              <path
                d="M20 480 L470 30"
                stroke="url(#g3)"
                strokeWidth="2"
                strokeDasharray="2 8"
              />
              <path
                d="M60 270 L180 150 H410 V380 L290 500 V270 Z"
                fill="url(#g2)"
                transform="translate(-36 -36)"
              />
              <path
                d="M60 270 L180 150 H410 V380 L290 500 V270 Z"
                fill="rgba(255,255,255,.16)"
                transform="translate(-18 -18)"
              />
              {/* Echoes of the arrow launch out towards the top right. */}
              <path className="echo" d={ARROW} />
              <path className="echo" d={ARROW} style={{ animationDelay: "-1.6s" }} />
              <path className="core" d={ARROW} fill="url(#g1)" />
              {/* Small arrows fly out of the big one along the dotted path. */}
              {FLY.map((f, i) => (
                <g key={i} className="fly" style={{ animationDelay: f.delay, ["--s" as string]: f.s }}>
                  <path d="M-21 3 -8 -10H21V19L8 32V3Z" transform="translate(0 -11)" fill={f.c} />
                </g>
              ))}
            </svg>
            {CHIPS.map((c, i) => (
              <span
                key={i}
                className="chip fl"
                style={{ ...c.style, animationDelay: c.delay }}
              >
                <b />
                {t.dests[i]}
              </span>
            ))}
            <span
              className="chip fl"
              style={{ left: "12%", bottom: "4%", animationDelay: "-3s" }}
            >
              <b />
              {t.bk}
            </span>
          </div>
        </div>
      </header>

      <main>
        <section className="band about" id="about">
          <div className="w">
            <div>
              <h2>{t.ab}</h2>
              <p className="k">{t.ab1}</p>
              <p>{t.ab2}</p>
              <span className="partner">{t.abp}</span>
            </div>
            <div className="stats">
              <div className="stat">
                <strong>350+</strong>
                <span>{t.s1}</span>
              </div>
              <div className="stat">
                <strong>20+</strong>
                <span>{t.s2}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="band mist" id="programmes">
          <div className="w">
            <div className="head">
              <h2>{t.pr}</h2>
              <p>{t.pri}</p>
            </div>
            <div className="cards">
              {t.progs.map(([title, text]) => (
                <div className="card" key={title}>
                  <div className="ic">
                    <Chevron size={22} color="#00F2FF" />
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <p className="note">{t.prn}</p>
          </div>
        </section>

        <section className="band grad" id="dest">
          <ChevronPattern seed={2} />
          <div className="w rel">
            <h2 style={{ marginBottom: 32 }}>{t.de}</h2>
            <div className="dest">
              {t.dests.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
          </div>
        </section>

        <section className="band" id="services">
          <div className="w">
            <div className="head">
              <h2>{t.sv}</h2>
              <p>{t.svn}</p>
            </div>
            <div className="svc">
              {t.svcs.map(([title, text]) => (
                <div key={title}>
                  <Chevron />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="band mist" id="journey">
          <div className="w">
            <h2 style={{ marginBottom: 36 }}>{t.jo}</h2>
            <div className="steps">
              {t.steps.map((s, i) => (
                <div key={s}>
                  <i style={{ width: `${(i + 1) * 20}%` }} />
                  <b>{s}</b>
                </div>
              ))}
            </div>
            <p className="jt">{t.jot}</p>
          </div>
        </section>

        <section className="band" id="students">
          <div className="w split">
            <div className="box s">
              <h2>{t.sp}</h2>
              <p style={{ fontSize: 18 }}>{t.spt}</p>
              <a className="btn" href="#consultation">
                {t.c2}
              </a>
            </div>
            <div className="box v">
              <h2>{t.vi}</h2>
              <p>{t.vit}</p>
            </div>
          </div>
        </section>

        <section className="band grad" id="partners">
          <ChevronPattern seed={3} />
          <div className="w rel">
            <div className="head">
              <div>
                <h2>{t.pa}</h2>
                <p className="sub">{t.pas}</p>
              </div>
              <p>{t.pat}</p>
            </div>
            <div className="pl">
              {t.pl.map(([title, text]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <div className="bp">
              <div>
                <h2 style={{ fontSize: "clamp(28px,3.6vw,40px)" }}>{t.c3}</h2>
                <p>{t.bpt}</p>
              </div>
              <a className="btn o" href="#partnership">
                {t.c3}
              </a>
            </div>
          </div>
        </section>

        <section className="band mist req" id="request">
          <span id="consultation" />
          <span id="partnership" />
          <div className="w">
            <div className="intro">
              <h2>{t.fo}</h2>
              <p>{t.fot}</p>
              {(wa || mail || ig) && (
                <div className="ways">
                  {wa && (
                    <a href={wa} target="_blank" rel="noopener">
                      <Chevron size={22} />
                      <span>
                        <small>WhatsApp</small>
                        {contacts.whatsapp}
                      </span>
                    </a>
                  )}
                  {mail && (
                    <a href={mail}>
                      <Chevron size={22} />
                      <span>
                        <small>Email</small>
                        {contacts.email}
                      </span>
                    </a>
                  )}
                  {ig && (
                    <a href={ig} target="_blank" rel="noopener">
                      <Chevron size={22} />
                      <span>
                        <small>Instagram</small>
                        {contacts.instagram}
                      </span>
                    </a>
                  )}
                </div>
              )}
            </div>
            <RequestForm locale={locale} t={t} contacts={contacts} />
          </div>
        </section>
      </main>

      <footer className="band foot" id="contact">
        <div className="w">
          <div>
            <h2 style={{ marginBottom: 28 }}>{t.co}</h2>
            <div className="lockup">
              <GpiMark />
              <span>
                Global
                <br />
                Pathway
                <br />
                Institute
              </span>
            </div>
            <address>
              <b>Global Pathway Institute</b>
              <br />
              {t.addr}
              <br />
              gpi.edu.kg
              {wa && (
                <>
                  <br />
                  WhatsApp:{" "}
                  <a href={wa} target="_blank" rel="noopener">
                    {contacts.whatsapp}
                  </a>
                </>
              )}
              {mail && (
                <>
                  <br />
                  <a href={mail}>{contacts.email}</a>
                </>
              )}
              {ig && (
                <>
                  <br />
                  Instagram:{" "}
                  <a href={ig} target="_blank" rel="noopener">
                    {contacts.instagram}
                  </a>
                </>
              )}
            </address>
          </div>
          <div className="cta" style={{ justifyContent: "flex-end" }}>
            <a className="btn o" href="#consultation">
              {t.c4}
            </a>
            <a className="btn l" href="#partnership">
              {t.c3}
            </a>
          </div>
          <p className="legal">
            © {new Date().getFullYear()} Global Pathway Institute
          </p>
        </div>
      </footer>
    </div>
  );
}
