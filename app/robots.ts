import type { MetadataRoute } from "next";

import { absoluteUrl, SEO_ENABLED } from "@/lib/site";

/**
 * Every unique /person and /movie page a crawler opens is a full server render that
 * calls TMDB. Crawlers that bring no search traffic (SEO scrapers, AI training and
 * answer-engine bots, Apple and Meta indexers) were the bulk of the Worker's traffic, so
 * they are kept out. Googlebot and Bingbot are not listed, so they follow the "*" rule.
 * GoogleOther is Google's crawler for non-Search uses, so blocking it leaves Google Search
 * alone. Remove an entry here to let that crawler back in.
 */
const BLOCKED_CRAWLERS = [
  "Applebot",
  "Amazonbot",
  "meta-externalagent",
  "meta-webindexer",
  "ClaudeBot",
  "Claude-SearchBot",
  "anthropic-ai",
  "GoogleOther",
  "GPTBot",
  "ChatGPT-User",
  "PerplexityBot",
  "CCBot",
  "Bytespider",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "DataForSeoBot",
  "BLEXBot",
  "PetalBot",
  "Barkrowler",
  "Epochal-Search",
];

export default function robots(): MetadataRoute.Robots {
  // Even when SEO_ENABLED is false, keep Googlebot/Bingbot allowed to crawl so they can
  // read the X-Robots-Tag / meta noindex directives and drop existing URLs from search.
  return {
    rules: [
      { userAgent: BLOCKED_CRAWLERS, disallow: "/" },
      // Genre-filtered catalog URLs: their canonical is the unfiltered page, so crawling them adds nothing.
      { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/*?*genres="] },
    ],
    ...(SEO_ENABLED ? { sitemap: absoluteUrl("/sitemap.xml") } : {}),
  };
}
