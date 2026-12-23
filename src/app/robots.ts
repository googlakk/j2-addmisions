import type { MetadataRoute } from "next";
import { SITE_URL } from "@/site/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Staff and participant pages are crawlable but carry noindex (X-Robots-Tag from the proxy),
        // so search engines can see that tag and drop them.
        disallow: ["/api/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
