import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import { Dial, yearLabels } from "@/components/broadcast-graphics";
import { ReleaseHistory } from "@/components/release-history";
import { defaultModes, modeAbbreviation, StationDirectory } from "@/components/station-directory";
import { getArchive, getGame, type GameView } from "@/lib/catalog.server";
import { formatList, plural } from "@/lib/format";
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
  }));

  return (
    <>
      <ArchiveHeader currentGame={game.slug} onGamePage />
      <main id="main" tabIndex={-1} className="page-wrap">
        <div className="page-banner page-banner--dial">
          <div className="shell page-intro page-intro--game">
            <div className="game-hero__head">
              <div className="game-hero__copy">
                <h1 className="page-title">{game.game.name}</h1>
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
        </div>

        <div className="shell page">
          <div className={game.game.modes.length > 1 ? "split split--game split--game-modes" : "split split--game"}>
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

              {game.game.modes.length > 1 ? (
                <section aria-labelledby="modes-heading" className="split__modes side-card">
                  <h2 id="modes-heading" className="section-title">
                    Game modes
                  </h2>
                  <ul className="mode-list">
                    {modeCounts.map((mode) => (
                      <li key={mode.id}>
                        <span className="mode-list__name">{mode.name}</span>
                        <span className="mode-list__count">{plural(mode.stations, "station")}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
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
