import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import { Dial, yearLabels } from "@/components/broadcast-graphics";
import { RadioReceiver } from "@/components/radio-receiver";
import { ReleaseHistory } from "@/components/release-history";
import { defaultModes, modeAbbreviation, StationDirectory } from "@/components/station-directory";
import { getArchive, getGame, type GameView } from "@/lib/catalog.server";
import { formatDate, formatList, keepPlatformsTogether, plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";

export const dynamicParams = false;

interface GamePageProps {
  params: Promise<{ game: string }>;
}

export function generateStaticParams() {
  return getArchive().games.map((game) => ({ game: game.slug }));
}

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const game = getGame((await params).game);
  if (!game) return {};
  return {
    title: `${game.game.name} radio stations`,
    description: `${summary(game)} Station directory and release history for ${game.game.name}.`,
  };
}

function summary(game: GameView): string {
  return `${plural(game.stations.length, "station")}, ${plural(game.playlistCount, "playlist")} and ${plural(
    game.trackCount,
    "track",
  )}.`;
}

/** The short mark under a game on the year scale: its numeral, or the initials of its subtitle ("VC"). */
function scaleLabel(game: GameView): string {
  const distinct = game.title.distinct;
  if (/^[IVX]+$/.test(distinct)) return distinct;
  return distinct
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("");
}

const PLATFORM_WORDS = /PlayStation|Xbox|PS\d|Windows|PC\b|iOS|Android|Switch|console/i;

const PLATFORM_NAMES: Readonly<Record<string, string>> = {
  PS2: "PlayStation 2",
  PS3: "PlayStation 3",
  PS4: "PlayStation 4",
  PS5: "PlayStation 5",
};

/**
 * The platform of a release, for display in one format ("PlayStation 3 and Xbox 360"): taken from
 * the parenthesised part of its name when that names a platform ("GTA V launch (PS3 / Xbox 360)"),
 * else from its scope when the scope names one ("PlayStation 2, North America"). Abbreviations are
 * spelled out and any region after a comma is dropped (Release history keeps it). Null when
 * neither names a platform, so a scope such as "Original stations" is never shown as one.
 */
function releasePlatform(name: string, scope: string): string | null {
  const parenthesised = /\(([^)]+)\)/.exec(name)?.[1];
  const source = parenthesised && PLATFORM_WORDS.test(parenthesised) ? parenthesised : PLATFORM_WORDS.test(scope) ? scope : null;
  if (!source) return null;
  const platforms = (source.split(",")[0] ?? source)
    .split(/\s*(?:\/|\band\b)\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => PLATFORM_NAMES[part] ?? part);
  return keepPlatformsTogether(formatList(platforms));
}

const KINDS: { kind: GameView["stations"][number]["station"]["kind"]; label: string }[] = [
  { kind: "music", label: "Music" },
  { kind: "talk", label: "Talk" },
  { kind: "custom", label: "Your own music" },
  { kind: "media-player", label: "Media player" },
];

export default async function GamePage({ params }: GamePageProps) {
  const game = getGame((await params).game);
  if (!game) notFound();

  const { games } = getArchive();
  const firstYear = games[0]?.launchYear ?? game.launchYear;
  const lastYear = Math.max(games.at(-1)?.launchYear ?? game.launchYear, firstYear + 1);
  const defaults = defaultModes(game);
  const modeCounts = game.game.modes.map((mode) => ({
    ...mode,
    stations: game.stations.filter((station) => station.station.modeIds.includes(mode.id)).length,
    // Stations that play in this mode and no other.
    only: game.stations.filter(
      (station) => station.station.modeIds.length === 1 && station.station.modeIds[0] === mode.id,
    ).length,
  }));
  const firstRelease = game.releases.find((release) => release.release.date === game.launchDate);
  const platform = firstRelease ? releasePlatform(firstRelease.release.name, firstRelease.release.scope) : null;
  const kindCounts = KINDS.map((kind) => ({
    ...kind,
    count: game.stations.filter((station) => station.station.kind === kind.kind).length,
  })).filter((kind) => kind.count > 0);

  return (
    <>
      <ArchiveHeader currentGame={game.slug} onGamePage />
      <main id="main" tabIndex={-1} className="page-wrap" data-game={game.slug}>
        <div className="page-banner page-banner--receiver">
          <div className="shell page-intro page-intro--game receiver-layout">
            <div>
              <div className="game-hero__head">
                <div className="game-hero__copy">
                  <h1 className="page-title">
                    {game.title.series ? `${game.title.series} ` : null}<span className="nowrap">{game.title.distinct}</span>
                  </h1>
                  <p className="lede">
                    <span className="visually-hidden dial-fallback">Released in {game.launchYear}. </span>
                    {summary(game)} {game.playbackCaveat}
                  </p>
                </div>
                <p className="page-intro__jump">
                  <a href="#releases" className="banner-action banner-action--outline">
                    Release history
                  </a>
                  <Link prefetch={false} href={searchHref({ game: game.slug })} className="banner-action banner-action--gold">
                    Search this game
                  </Link>
                </p>
              </div>
              <Dial
                className="dial--years"
                min={firstYear}
                max={lastYear}
                labels={yearLabels(firstYear, lastYear, [game.launchYear])}
                steps={(lastYear - firstYear) * 4}
                major={4}
                marks={games.map((other) => ({
                  value: other.launchYear,
                  label: other.shortName,
                  short: scaleLabel(other),
                  lit: other.slug === game.slug,
                }))}
                needle={game.launchYear}
              />
            </div>
            <RadioReceiver games={[game]} />
          </div>
        </div>

        <div className="shell page">
          <div className="split split--game">
            {/* Stations and Game modes share a first row, so the sticky modes card stops at its end. */}
            <div className="split__top">
              <section aria-labelledby="stations-heading" className="split__main">
                <h2 id="stations-heading" className="section-title">
                  Stations
                </h2>
                {defaults ? (
                  <p className="mode-default">
                    Unmarked stations play in {formatList(defaults.names)}. Stations that differ are tagged.
                  </p>
                ) : game.game.modes.length > 1 ? (
                  <p className="mode-default">
                    Modes:{" "}
                    {game.game.modes.map((mode, index) => (
                      <span key={mode.id}>
                        <abbr className="mode-key" title={mode.name}>
                          {modeAbbreviation(mode.name)}
                        </abbr>{" "}
                        is {mode.name}
                        {index < game.game.modes.length - 1 ? ", " : "."}
                      </span>
                    ))}
                  </p>
                ) : null}
                <StationDirectory game={game} />
              </section>

              <section aria-labelledby="glance-heading" className="split__modes side-card glance">
                <h2 id="glance-heading" className="section-title">
                  At a glance
                </h2>
                <dl className="glance__facts">
                  {firstRelease ? (
                    <>
                      <div>
                        <dt>First release</dt>
                        <dd>{formatDate(firstRelease.release.date)}</dd>
                      </div>
                      {platform ? (
                        <div>
                          <dt>Platform</dt>
                          <dd>{platform}</dd>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  <div>
                    <dt>Releases</dt>
                    <dd>
                      <a href="#releases">{plural(game.releases.length, "release")}</a>
                    </dd>
                  </div>
                </dl>
                <h3 className="glance__title">Stations by kind</h3>
                <ul className="mode-list">
                  {kindCounts.map((kind) => (
                    <li key={kind.kind}>
                      <span className="mode-list__name">{kind.label}</span>
                      <span className="mode-list__count">{plural(kind.count, "station")}</span>
                    </li>
                  ))}
                </ul>
                {game.game.modes.length > 1 ? (
                  <>
                    <h3 id="modes-heading" className="glance__title">
                      Game modes
                    </h3>
                    <ul className="mode-list">
                      {modeCounts.map((mode) => (
                        <li key={mode.id}>
                          <Link
                            prefetch={false}
                            href={searchHref({ game: game.game.id, mode: mode.id })}
                            className="mode-list__name"
                          >
                            <span className="visually-hidden">Search </span>
                            {mode.name}
                          </Link>
                          <span className="mode-list__count">{plural(mode.stations, "station")}</span>
                        </li>
                      ))}
                      {defaults
                        ? modeCounts
                            .filter((mode) => mode.only > 0)
                            .map((mode) => (
                              <li key={`${mode.id}-only`}>
                                <span className="mode-list__name">{mode.name} only</span>
                                <span className="mode-list__count">{plural(mode.only, "station")}</span>
                              </li>
                            ))
                        : null}
                    </ul>
                  </>
                ) : null}
              </section>
            </div>

            <section id="releases" aria-labelledby="releases-heading" className="split__releases side-block">
              <h2 id="releases-heading" className="section-title">
                Release history
              </h2>
              <ReleaseHistory game={game} />
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
