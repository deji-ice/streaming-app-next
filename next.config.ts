import type { NextConfig } from "next";

/**
 * The site's one public address; keep it in sync with lib/site.ts (this file cannot import
 * app code). The old workers.dev address and www get a permanent redirect here, path and
 * query kept.
 *
 * workers.dev has to be redirected by the app: Cloudflare's redirect rules only work on
 * zones you own. www is also redirected by a rule on the streamscapex.app zone, before it
 * reaches the Worker; the entry below only covers www if it is ever attached to the Worker.
 *
 * Host values carry their own ^ and $: OpenNext tests them unanchored, so without them
 * "stream.scapex.workers.dev" would also match version preview hosts such as
 * "1a2b3c-stream.scapex.workers.dev" (those must keep working for testing a deploy).
 */
const SITE_ORIGIN = "https://streamscapex.app";

/** Keep in sync with SEO_ENABLED in lib/site.ts and the Cloudflare X-Robots-Tag transform rule. */
const SEO_ENABLED = false;

const nextConfig: NextConfig = {
  async redirects() {
    // Each host gets two rules, the root first. OpenNext (the Cloudflare adapter) fills in
    // ":path*" only when the source captured something, so for "/" a single catch-all sent
    // people to the literal address "https://streamscapex.app/:path*". Next's own server
    // fills it in anyway, so `next dev` cannot catch this. After changing these rules, run
    // `node scripts/check-redirects.mjs` (found 2026-11-19).
    const hosts = ["^stream\\.[^.]+\\.workers\\.dev$", "^www\\.streamscapex\\.app$"];
    return hosts.flatMap((host) => [
      { source: "/", has: [{ type: "host" as const, value: host }], destination: SITE_ORIGIN, permanent: true },
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${SITE_ORIGIN}/:path*`,
        permanent: true,
      },
    ]);
  },
  // TMDB already serves resized renditions, so the custom loader maps each
  // requested width to a valid TMDB size bucket instead of running the
  // Next optimizer (see lib/tmdb-image-loader.ts and design spec section 4).
  images: {
    loader: 'custom',
    // Root-level shim (see image-loader.ts): a subfolder path breaks Turbopack on Windows.
    loaderFile: './image-loader.ts',
    imageSizes: [92, 154, 185, 300, 342],
    deviceSizes: [500, 780, 1280, 1920],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'image.tmdb.org',
        pathname: '/t/p/**'
      }
    ]
  },
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          ...(!SEO_ENABLED
            ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }]
            : []),
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
              "style-src 'self' 'unsafe-inline'",
              // Intentional allowlist of the streaming sources in lib/stream-providers.ts
              // plus YouTube (trailers). Add a provider's domain here when you add it to the registry.
              "frame-src 'self' https://vidsrc.to https://*.vidsrc.to https://vidlink.pro https://*.vidlink.pro https://player.videasy.ws https://*.videasy.ws https://vidy.st https://*.vidy.st https://www.youtube.com https://www.youtube-nocookie.com",
              "img-src 'self' https: data: blob:",
              "media-src 'self' https: data: blob:",
              "connect-src 'self' https: data: blob:",
              "worker-src 'self' blob:",
            ].join('; ')
          }
        ]
      }
    ];
  }
};

export default nextConfig;
