import type { MetadataRoute } from "next";
import { SITE_URL } from "@/site/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Staff and participant areas are not for search engines.
        disallow: ["/api/", "/mock-pay/", "/*/admin", "/*/login", "/*/cabinet", "/*/profile", "/*/test/", "/*/second-round", "/*/admission-2027"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
