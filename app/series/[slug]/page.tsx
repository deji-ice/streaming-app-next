import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { FavoriteToggle, ShareButton, WatchlistToggle, type SaveTarget } from "@/components/details/actions";
import { CastRail } from "@/components/details/cast-rail";
import { countryNames, languageName, plural } from "@/components/details/detail-format";
import { factRow, FactsList, PeopleList } from "@/components/details/facts-list";
import { FunFacts } from "@/components/details/fun-facts";
import { blockGap, pageWrapper, playerHeight } from "@/components/details/layout-classes";
import { LogoChipList } from "@/components/details/logo-chip-list";
import { MetaLink, RatingPill } from "@/components/details/meta-items";
import { buildDetailMetadata } from "@/components/details/metadata";
import { OverviewSection } from "@/components/details/overview-section";
import { PlayerBand } from "@/components/details/player-band";
import { RecommendationsRail } from "@/components/details/recommendations-rail";
import { SeriesPlaybackSection } from "@/components/details/series-playback-section";
import {
  defaultSeasonNumber,
  listedSeasons,
  nextEpisodeLabel,
  runLabel,
  todayIso,
} from "@/components/details/series-utils";
import { EpisodesRailSkeleton, FunFactsSkeleton } from "@/components/details/skeletons";
import { hasWatchOptions, StreamingOn } from "@/components/details/streaming-on";
import { TitleHeader } from "@/components/details/title-header";
import { UnavailablePlayer } from "@/components/details/unavailable-player";
import { MetaRow } from "@/components/ds/meta-row";
import { Rating } from "@/components/ds/rating";
import { TrailerButton, VideoRail } from "@/components/ds/trailer";
import { SponsorBanner } from "@/components/sponsor/sponsor-banner";
import { formatDate, formatRuntime } from "@/lib/format";
import { companyHref, mediaHref, networkHref, parseIdFromSlug } from "@/lib/slug";
import { isTakenDown } from "@/lib/takedowns";
import { getTv, isTmdbNotFound, type TvDTO } from "@/lib/tmdb";
import { selectWatchProviders } from "@/lib/tmdb/providers";
import { cn } from "@/lib/utils";

// Series details change slowly: regenerate at most every 6 hours. Season and
// episode selection happen client-side via /api/season so crawlers cannot
// trigger fresh SSR renders with ?season=&episode= query permutations.
export const revalidate = 21600;

export async function generateStaticParams() {
  return [];
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Loads the series for a route slug. getTv is request-cached, so generateMetadata and the
 * page share one TMDB call. Only a real TMDB "not found" becomes a 404; other errors reach
 * app/error.tsx.
 */
async function loadTv(slug: string): Promise<TvDTO> {
  const id = parseIdFromSlug(slug);
  if (id === null) notFound();
  try {
    return await getTv(id);
  } catch (error) {
    if (isTmdbNotFound(error)) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const tv = await loadTv(slug);
  return buildDetailMetadata({
    kind: "tv",
    title: tv.title,
    year: tv.year,
    overview: tv.overview,
    canonicalPath: mediaHref("tv", tv.id, tv.title),
    backdropPath: tv.backdropPath,
    posterPath: tv.posterPath,
  });
}

export default async function SeriesPage({ params }: PageProps) {
  const { slug } = await params;
  const tv = await loadTv(slug);

  // One URL per series: send legacy and mistyped slugs to the normalized one.
  const basePath = mediaHref("tv", tv.id, tv.title);
  if (`/series/${slug}` !== basePath) permanentRedirect(basePath);

  const seasons = listedSeasons(tv.seasons);
  const defaultSeason = defaultSeasonNumber(tv, todayIso());

  const providers = selectWatchProviders(tv.watchProviders, "US");
  const watchOptionsAvailable = hasWatchOptions(providers);
  const takenDown = isTakenDown("tv", tv.id);
  const saveTarget: SaveTarget = {
    tmdbId: tv.id,
    mediaType: "tv",
    title: tv.title,
    posterPath: tv.posterPath,
    backdropPath: tv.backdropPath,
    voteAverage: tv.rating,
    releaseDate: tv.firstAirDate,
  };
  const episodeRuntime = formatRuntime(tv.episodeRuntime);
  const nextEpisode = nextEpisodeLabel(tv.nextEpisodeToAir);
  const language = languageName(tv.originalLanguage, tv.spokenLanguages);
  const lastAired = tv.lastAirDate && tv.lastAirDate !== tv.firstAirDate ? formatDate(tv.lastAirDate, "long") : null;

  return (
    <>
      <Suspense
        fallback={
          <>
            <PlayerBand>
              {takenDown ? (
                <UnavailablePlayer
                  backdropPath={tv.backdropPath ?? tv.posterPath}
                  hasWatchOptions={watchOptionsAvailable}
                />
              ) : (
                <div className={cn("w-full bg-muted", playerHeight)} />
              )}
            </PlayerBand>
            <EpisodesRailSkeleton withPills={seasons.length > 1} announce={false} />
          </>
        }
      >
        <SeriesPlaybackSection
          tvId={tv.id}
          title={tv.title}
          posterPath={tv.posterPath}
          backdropPath={tv.backdropPath}
          basePath={basePath}
          ended={tv.ended}
          takenDown={takenDown}
          hasWatchOptions={watchOptionsAvailable}
          seasons={seasons}
          defaultSeason={defaultSeason}
        />
      </Suspense>

      <div className={cn(pageWrapper, "flex flex-col pt-2 md:pt-4", blockGap)}>
        <TitleHeader
          title={tv.title}
          posterPath={tv.posterPath}
          logo={tv.logo}
          tagline={tv.tagline}
          meta={
            <MetaRow
              items={[
                runLabel(tv),
                tv.contentRating ? <RatingPill key="content-rating">{tv.contentRating}</RatingPill> : null,
                tv.numberOfSeasons > 0 ? plural(tv.numberOfSeasons, "season") : null,
                episodeRuntime ? `${episodeRuntime} per episode` : null,
                ...tv.genres.map((genre) => (
                  <MetaLink key={genre.id} href={`/series?genres=${genre.id}`}>
                    {genre.name}
                  </MetaLink>
                )),
              ]}
            />
          }
          rating={<Rating value={tv.rating} votes={tv.voteCount} showSource size="md" />}
          actions={
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {tv.trailer ? <TrailerButton videos={tv.videos} title={tv.title} /> : null}
              <WatchlistToggle target={saveTarget} />
              <FavoriteToggle target={saveTarget} />
              <ShareButton title={tv.title} />
            </div>
          }
        />

        <OverviewSection
          overview={tv.overview}
          funFacts={
            <Suspense fallback={<FunFactsSkeleton />}>
              <FunFacts type="tv" wikidataId={tv.externalIds.wikidataId} tmdb={tv} />
            </Suspense>
          }
          credits={
            watchOptionsAvailable || tv.networks.length > 0 || tv.productionCompanies.length > 0 ? (
              <>
                <StreamingOn providers={providers} regionLabel="In the United States" />
                <LogoChipList
                  title={tv.networks.length > 1 ? "Networks" : "Network"}
                  headingId="network-heading"
                  items={tv.networks.map((network) => ({
                    id: network.id,
                    name: network.name,
                    logoPath: network.logoPath,
                    href: networkHref(network.id, network.name),
                  }))}
                />
                <LogoChipList
                  title="Production"
                  headingId="production-heading"
                  items={tv.productionCompanies.map((company) => ({
                    id: company.id,
                    name: company.name,
                    logoPath: company.logoPath,
                    href: companyHref(company.id, company.name),
                  }))}
                />
              </>
            ) : null
          }
        >
          <FactsList
            rows={[
              factRow("Created by", tv.createdBy.length > 0 ? <PeopleList people={tv.createdBy} /> : null),
              factRow(
                "Status",
                tv.status || nextEpisode ? (
                  <>
                    {tv.status}
                    {nextEpisode ? (
                      <span className={cn("text-muted-foreground", tv.status && "block")}>{nextEpisode}</span>
                    ) : null}
                  </>
                ) : null,
              ),
              factRow("Seasons", tv.numberOfSeasons > 0 ? String(tv.numberOfSeasons) : null),
              factRow("Episodes", tv.numberOfEpisodes > 0 ? String(tv.numberOfEpisodes) : null),
              factRow("Original title", tv.originalTitle !== tv.title ? tv.originalTitle : null),
              factRow("First aired", formatDate(tv.firstAirDate, "long")),
              factRow("Last aired", lastAired),
              factRow("Original language", language),
              factRow("Countries", countryNames(tv.productionCountries) ?? (tv.originCountry.join(", ") || null)),
            ]}
          />
        </OverviewSection>
      </div>

      {/* Between the details and the rails, away from the player. */}
      <SponsorBanner className="pt-10 md:pt-14" />

      <div className="mt-6 md:mt-8">
        <CastRail title={tv.title} cast={tv.cast} crew={tv.crew} />
        <VideoRail videos={tv.videos} title={tv.title} />
        <RecommendationsRail items={tv.recommendations} />
      </div>
    </>
  );
}
