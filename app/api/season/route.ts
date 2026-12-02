import { NextRequest, NextResponse } from "next/server";
import { parseCountParam } from "@/components/details/series-utils";
import { getSeason, isTmdbNotFound } from "@/lib/tmdb";

/**
 * GET /api/season?tvId=<id>&season=<n>&ended=<0|1>
 *
 * Returns episodes for one season from the cached getSeason loader.
 * Finished shows ("ended=1") are cached longer at the browser and CDN edge.
 */

const ACTIVE_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
};
const ENDED_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
};

function parsePositiveInt(value: string | null): number | null {
  if (!value || !/^\d{1,10}$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tvId = parsePositiveInt(params.get("tvId"));
  const season = parseCountParam(params.get("season") ?? undefined, { allowZero: true });

  if (tvId === null || season === null) {
    return NextResponse.json(
      { error: "tvId (positive integer) and season (0..9999) are required", episodes: [] },
      { status: 400 },
    );
  }

  const ended = params.get("ended") === "1";

  try {
    const data = await getSeason(tvId, season, { ended });
    return NextResponse.json(
      { seasonNumber: data.seasonNumber, episodes: data.episodes },
      { headers: ended ? ENDED_CACHE_HEADERS : ACTIVE_CACHE_HEADERS },
    );
  } catch (error) {
    if (isTmdbNotFound(error)) {
      return NextResponse.json(
        { seasonNumber: season, episodes: [] },
        { status: 404, headers: { "Cache-Control": "public, max-age=300" } },
      );
    }
    console.error("Season API error:", error);
    return NextResponse.json(
      { error: "Failed to load season", episodes: [] },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
