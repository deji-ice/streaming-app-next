import type { MetadataRoute } from "next";

import { hasDonations } from "@/lib/donate";
import { absoluteUrl, SEO_ENABLED } from "@/lib/site";
import { providerHref } from "@/lib/slug";
import { CURATED_PROVIDERS } from "@/lib/tmdb/providers";

/**
 * A deliberately small sitemap (about 15 URLs): the main pages and the streaming service
 * pages.
 *
 * Left out on purpose: movie and series pages (noindex since Nov 2026, see
 * components/details/metadata.ts, because anti-piracy firms find the player pages through
 * search and send copyright notices; this sitemap used to list the in-theaters and trending
 * titles, the ones they chase hardest), /person pages and deep catalog pages (each crawl is
 * an uncached render that calls TMDB, and crawlers on those pages ran up the Nov 2026
 * Cloudflare bill), genre-filtered URLs (blocked in robots.txt), and the personal pages
 * (history, watchlist, favorites, profile, dashboard, recommendations, search) that have
 * nothing to index.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SEO_ENABLED) return [];

  return [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/movie"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/series"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/browse"), changeFrequency: "weekly", priority: 0.6 },
    ...CURATED_PROVIDERS.map((provider) => ({
      url: absoluteUrl(providerHref(provider.slug)),
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    { url: absoluteUrl("/about"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/legal/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/legal/privacy"), changeFrequency: "yearly", priority: 0.2 },
    ...(hasDonations ? [{ url: absoluteUrl("/donate"), changeFrequency: "yearly" as const, priority: 0.2 }] : []),
  ];
}
