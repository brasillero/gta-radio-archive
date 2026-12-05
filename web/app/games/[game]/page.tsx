import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import { ReleaseHistory } from "@/components/release-history";
import { StationDirectory } from "@/components/station-directory";
import { getArchive, getGame, type GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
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

export default async function GamePage({ params }: GamePageProps) {
  const game = getGame((await params).game);
  if (!game) notFound();

  const modeCounts = game.game.modes.map((mode) => ({
    ...mode,
    stations: game.stations.filter((station) => station.station.modeIds.includes(mode.id)).length,
  }));

  return (
    <>
      <ArchiveHeader currentGame={game.slug} onGamePage />
      <main id="main" tabIndex={-1} className="shell page">
        <div className="page-intro">
          <h1 className="page-title">{game.game.name}</h1>
          <p className="lede">
            {summary(game)} {game.playbackCaveat}
          </p>
          <p className="page-intro__jump">
            <a href="#releases">Release history</a>
            <Link prefetch={false} href={searchHref({ game: game.slug })}>Search this game</Link>
          </p>
        </div>

        <div className="split split--game">
          <section aria-labelledby="stations-heading" className="split__main">
            <h2 id="stations-heading" className="section-title">
              Stations
            </h2>
            <StationDirectory game={game} />
          </section>

          <aside className="split__side" aria-label="Game details">
            {game.game.modes.length > 1 ? (
              <section aria-labelledby="modes-heading" className="side-block">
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
            <section id="releases" aria-labelledby="releases-heading" className="side-block">
              <h2 id="releases-heading" className="section-title">
                Release history
              </h2>
              <ReleaseHistory game={game} />
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}
