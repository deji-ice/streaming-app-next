"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { EpisodesRail } from "@/components/details/episodes";
import { PlayerBand } from "@/components/details/player-band";
import { parseCountParam } from "@/components/details/series-utils";
import { UnavailablePlayer } from "@/components/details/unavailable-player";
import VideoPlayer from "@/components/media/VideoPlayer";
import { RecordView } from "@/lib/history/record-view";
import type { SeasonSummaryDTO } from "@/lib/tmdb/types";

export interface SeriesPlaybackSectionProps {
  tvId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  basePath: string;
  ended: boolean;
  takenDown: boolean;
  hasWatchOptions: boolean;
  seasons: readonly SeasonSummaryDTO[];
  defaultSeason: number;
}

interface PlaybackPosition {
  season: number;
  episode: number;
  explicit: boolean;
}

export function SeriesPlaybackSection({
  tvId,
  title,
  posterPath,
  backdropPath,
  basePath,
  ended,
  takenDown,
  hasWatchOptions,
  seasons,
  defaultSeason,
}: SeriesPlaybackSectionProps) {
  const searchParams = useSearchParams();
  const seasonParam = searchParams.get("season") ?? undefined;
  const episodeParam = searchParams.get("episode") ?? undefined;

  const resolvedFromUrl = useMemo<PlaybackPosition>(() => {
    const requestedSeason = parseCountParam(seasonParam, { allowZero: true });
    const requestedEpisode = parseCountParam(episodeParam);
    const validSeason =
      requestedSeason !== null && seasons.some((season) => season.seasonNumber === requestedSeason)
        ? requestedSeason
        : defaultSeason;
    return {
      season: validSeason,
      episode: requestedEpisode ?? 1,
      explicit: requestedSeason !== null || requestedEpisode !== null,
    };
  }, [seasonParam, episodeParam, seasons, defaultSeason]);

  const [position, setPosition] = useState<PlaybackPosition>(resolvedFromUrl);

  useEffect(() => {
    setPosition(resolvedFromUrl);
  }, [resolvedFromUrl]);

  const updateUrl = useCallback(
    (nextSeason: number, nextEpisode: number) => {
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `${basePath}?season=${nextSeason}&episode=${nextEpisode}`);
      }
    },
    [basePath],
  );

  const handleSelectSeason = useCallback(
    (nextSeason: number) => {
      setPosition({ season: nextSeason, episode: 1, explicit: true });
      updateUrl(nextSeason, 1);
    },
    [updateUrl],
  );

  const handleSelectEpisode = useCallback(
    (nextEpisode: number) => {
      setPosition((prev) => {
        updateUrl(prev.season, nextEpisode);
        return { season: prev.season, episode: nextEpisode, explicit: true };
      });
    },
    [updateUrl],
  );

  const seasonLength = seasons.find((season) => season.seasonNumber === position.season)?.episodeCount;

  return (
    <>
      <PlayerBand>
        {takenDown ? (
          <UnavailablePlayer
            backdropPath={backdropPath ?? posterPath}
            hasWatchOptions={hasWatchOptions}
          />
        ) : (
          <VideoPlayer
            tmdbId={tvId}
            type="series"
            posterPath={backdropPath ?? posterPath ?? ""}
            title={title}
            episode={{ season: position.season, number: position.episode }}
            seasonLength={seasonLength || undefined}
            onNavigateEpisode={handleSelectEpisode}
          />
        )}
      </PlayerBand>

      {/* Episodes sit directly under the player: picking an episode is the main action here. */}
      <EpisodesRail
        tvId={tvId}
        ended={ended}
        seasons={seasons}
        currentSeason={position.season}
        currentEpisode={position.episode}
        onSelectSeason={handleSelectSeason}
        onSelectEpisode={handleSelectEpisode}
      />

      <RecordView
        tmdbId={tvId}
        mediaType="tv"
        title={title}
        posterPath={posterPath}
        backdropPath={backdropPath}
        season={position.explicit ? position.season : undefined}
        episode={position.explicit ? position.episode : undefined}
      />
    </>
  );
}
