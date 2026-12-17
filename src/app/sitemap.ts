import type { MetadataRoute } from "next";
import { siteLocales } from "@/lib/i18n";
import { SITE_URL, languageAlternates } from "@/site/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return siteLocales.map((l) => ({
    url: `${SITE_URL}/${l}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: l === "en" ? 1 : 0.9,
    alternates: { languages: languageAlternates() },
  }));
}
