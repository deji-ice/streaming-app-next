"use client";

import { PlayIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { focusRing, hoverTitle, hoverZoom, pillBase, pillVariants } from "@/components/ds/classes";
import { MetaRow } from "@/components/ds/meta-row";
import { Rail } from "@/components/ds/rail";
import { formatDate, formatRuntime } from "@/lib/format";
import { tmdbImage } from "@/lib/tmdb-image";
import type { EpisodeDTO, SeasonSummaryDTO } from "@/lib/tmdb/types";
import { cn } from "@/lib/utils";

import { ScrollActive } from "./scroll-active";
import { seasonLabel, todayIso } from "./series-utils";
import { EpisodesRailSkeleton } from "./skeletons";

/** Episode card width in the rail (same widths as LandscapeCard in rails). */
export const episodeCardWidth = "w-[75vw] sm:w-[280px] lg:w-80";

/** Maximum episodes rendered in the DOM at once for very long seasons (e.g. talk shows, daily soaps). */
const CHUNK_SIZE = 50;
const SEASON_STALE_MS = 30 * 60 * 1000;

interface SeasonApiResponse {
  seasonNumber?: number;
  episodes?: EpisodeDTO[];
}

async function fetchSeasonEpisodes(
  tvId: number,
  season: number,
  ended: boolean,
  signal: AbortSignal,
): Promise<EpisodeDTO[]> {
  const res = await fetch(`/api/season?tvId=${tvId}&season=${season}&ended=${ended ? 1 : 0}`, { signal });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Season request failed (${res.status})`);
  const data = (await res.json()) as SeasonApiResponse;
  return Array.isArray(data.episodes) ? data.episodes : [];
}

function NowPlaying() {
  return (
    <span className="inline-flex items-center gap-1 font-medium text-primary">
      <PlayIcon weight="fill" size={14} aria-hidden="true" />
      Now playing
    </span>
  );
}

interface EpisodeCardProps {
  episode: EpisodeDTO;
  current: boolean;
  /** Not aired yet: shown as "Airs {date}" and not interactive. */
  upcoming: boolean;
  onSelect: () => void;
}

/**
 * One episode: 16:9 still, "E{n}" and the title, a meta line and a two-line
 * overview. Uses a button instead of a link so switching episodes never triggers
 * a server render or exposes crawlable ?season=&episode= URLs.
 */
function EpisodeCard({ episode, current, upcoming, onSelect }: EpisodeCardProps) {
  const still = tmdbImage(episode.stillPath);
  const airDate = formatDate(episode.airDate);

  return (
    <div data-current={current ? "true" : undefined} className={cn("group relative", episodeCardWidth)}>
      <div
        className={cn(
          "relative aspect-video overflow-hidden rounded-media bg-muted",
          current && "ring-2 ring-primary ring-offset-2 ring-offset-background",
          upcoming && "opacity-60",
        )}
      >
        {still ? (
          <Image
            src={still}
            alt=""
            fill
            sizes="(min-width:1024px) 320px, (min-width:640px) 280px, 75vw"
            className={cn("object-cover", !upcoming && hoverZoom)}
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-sm font-medium tabular-nums text-subtle-foreground"
          >
            E{episode.episodeNumber}
          </span>
        )}
      </div>

      <h3 className="mt-2 line-clamp-2 text-sm font-medium leading-5 text-foreground">
        <span className="tabular-nums text-subtle-foreground">
          <span aria-hidden="true">E{episode.episodeNumber} </span>
          <span className="sr-only">Episode {episode.episodeNumber}: </span>
        </span>
        {upcoming ? (
          <span className="text-muted-foreground">{episode.name}</span>
        ) : (
          <button
            type="button"
            onClick={onSelect}
            aria-current={current ? "true" : undefined}
            className={cn(
              "text-left after:absolute after:inset-0 after:rounded-media focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background",
              hoverTitle,
            )}
          >
            {episode.name}
          </button>
        )}
      </h3>
      <MetaRow
        className="mt-0.5 text-[13px] leading-5"
        items={[
          current ? <NowPlaying key="now-playing" /> : null,
          formatRuntime(episode.runtime),
          upcoming ? (airDate ? `Airs ${airDate}` : null) : airDate,
        ]}
      />
      {episode.overview ? (
        <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{episode.overview}</p>
      ) : null}
    </div>
  );
}

/** Season pill buttons (client-side switch, episode resets to 1). */
function SeasonPills({
  seasons,
  currentSeason,
  onSelectSeason,
}: {
  seasons: readonly SeasonSummaryDTO[];
  currentSeason: number;
  onSelectSeason: (seasonNumber: number) => void;
}) {
  if (seasons.length < 2) return null;
  return (
    <nav aria-label="Seasons" className="mt-2">
      <ScrollActive className="no-scrollbar relative overflow-x-auto px-gutter scroll-px-gutter">
        <ul className="flex w-max gap-2 py-1">
          {seasons.map((season) => {
            const active = season.seasonNumber === currentSeason;
            return (
              <li key={season.seasonNumber}>
                <button
                  type="button"
                  onClick={() => onSelectSeason(season.seasonNumber)}
                  aria-current={active ? "true" : undefined}
                  className={cn(pillBase, active ? pillVariants.primary : pillVariants.secondary, focusRing)}
                >
                  {seasonLabel(season)}
                </button>
              </li>
            );
          })}
        </ul>
      </ScrollActive>
    </nav>
  );
}

/** Episode range pills shown only when a season has more than CHUNK_SIZE episodes. */
function EpisodeRangePills({
  episodes,
  chunkIndex,
  onSelectChunk,
}: {
  episodes: readonly EpisodeDTO[];
  chunkIndex: number;
  onSelectChunk: (index: number) => void;
}) {
  const chunkCount = Math.ceil(episodes.length / CHUNK_SIZE);
  if (chunkCount <= 1) return null;

  return (
    <nav aria-label="Episode ranges" className="mt-1.5">
      <div className="no-scrollbar relative overflow-x-auto px-gutter scroll-px-gutter">
        <ul className="flex w-max gap-2 py-1">
          {Array.from({ length: chunkCount }, (_, index) => {
            const start = index * CHUNK_SIZE;
            const end = Math.min(start + CHUNK_SIZE, episodes.length);
            const firstEp = episodes[start]?.episodeNumber ?? start + 1;
            const lastEp = episodes[end - 1]?.episodeNumber ?? end;
            const active = index === chunkIndex;
            return (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => onSelectChunk(index)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-medium tabular-nums transition-colors duration-150 ease-out",
                    active ? pillVariants.primary : pillVariants.secondary,
                    focusRing,
                  )}
                >
                  {firstEp}–{lastEp}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

export interface EpisodesRailProps {
  tvId: number;
  /** TvDTO.ended: lets a finished show's season be cached for a week. */
  ended: boolean;
  /** Seasons that have episodes (see listedSeasons). */
  seasons: readonly SeasonSummaryDTO[];
  currentSeason: number;
  currentEpisode: number;
  onSelectSeason: (seasonNumber: number) => void;
  onSelectEpisode: (episodeNumber: number) => void;
}

/**
 * Episodes of the current season as a full-bleed rail, loaded client-side via
 * the cached /api/season endpoint and paginated in chunks of 50 episodes.
 */
export function EpisodesRail({
  tvId,
  ended,
  seasons,
  currentSeason,
  currentEpisode,
  onSelectSeason,
  onSelectEpisode,
}: EpisodesRailProps) {
  const { data: episodes = [], isPending, isError } = useQuery({
    queryKey: ["season", tvId, currentSeason, ended ? 1 : 0] as const,
    queryFn: ({ signal }) => fetchSeasonEpisodes(tvId, currentSeason, ended, signal),
    staleTime: SEASON_STALE_MS,
  });

  const [chunkIndex, setChunkIndex] = useState(0);

  useEffect(() => {
    const activeIdx = episodes.findIndex((ep) => ep.episodeNumber === currentEpisode);
    setChunkIndex(activeIdx >= 0 ? Math.floor(activeIdx / CHUNK_SIZE) : 0);
  }, [currentSeason, currentEpisode, episodes]);

  const visibleEpisodes = useMemo(() => {
    const start = chunkIndex * CHUNK_SIZE;
    return episodes.slice(start, start + CHUNK_SIZE);
  }, [episodes, chunkIndex]);

  if (isPending) {
    return <EpisodesRailSkeleton withPills={seasons.length > 1} />;
  }

  const season = seasons.find((s) => s.seasonNumber === currentSeason);
  const summary = season ? (
    <p className="hidden text-[13px] tabular-nums text-subtle-foreground sm:block">
      {seasonLabel(season)}
      {episodes.length > 0 ? `, ${episodes.length} episodes` : ""}
    </p>
  ) : null;

  const controls = (
    <>
      <SeasonPills seasons={seasons} currentSeason={currentSeason} onSelectSeason={onSelectSeason} />
      <EpisodeRangePills episodes={episodes} chunkIndex={chunkIndex} onSelectChunk={setChunkIndex} />
    </>
  );

  if (episodes.length === 0) {
    return (
      <section aria-labelledby="episodes-heading" className="py-5 md:py-7">
        <div className="flex min-h-11 items-center px-gutter">
          <h2 id="episodes-heading" className="type-section text-foreground">
            Episodes
          </h2>
        </div>
        {controls}
        <p className="mt-3 px-gutter text-sm leading-6 text-muted-foreground">
          {isError
            ? "The episode list did not load. Reload the page to try again."
            : "There are no episodes listed for this season yet."}
        </p>
      </section>
    );
  }

  const today = todayIso();
  return (
    <Rail
      title="Episodes"
      headingId="episodes-heading"
      variant="landscape"
      action={summary}
      beforeList={controls}
      initialSelector='[data-current="true"]'
      // Sits right under the player and scrolls itself to the current episode.
      deferRender={false}
    >
      {visibleEpisodes.map((episode) => (
        <EpisodeCard
          key={episode.id}
          episode={episode}
          current={episode.episodeNumber === currentEpisode}
          upcoming={episode.airDate !== null && episode.airDate > today}
          onSelect={() => onSelectEpisode(episode.episodeNumber)}
        />
      ))}
    </Rail>
  );
}
