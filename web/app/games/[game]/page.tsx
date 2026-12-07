import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import { RadioReceiver } from "@/components/radio-receiver";
import { ReleaseHistory } from "@/components/release-history";
import { WorldPresets } from "@/components/world-directory";
import { WorldScene } from "@/components/world-scenes";
import { getArchive, getGame, type GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";
import { getWorld } from "@/lib/worlds";

export const dynamicParams = false;

interface GamePageProps {
  params: Promise<{ game: string }>;
}

export function generateStaticParams() {
  return getArchive().games.map((game) => ({ game: game.slug }));
}

function summary(game: GameView) {
  return `${plural(game.stations.length, "station")} · ${plural(game.playlistCount, "setlist")} · ${plural(game.trackCount, "track")}`;
}

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const game = getGame((await params).game);
  if (!game) return {};
  return {
    title: `${game.game.name} radio stations`,
    description: `Station presets and release history for ${game.game.name}. ${summary(game)}.`,
  };
}

export default async function GamePage({ params }: GamePageProps) {
  const game = getGame((await params).game);
  if (!game) notFound();
  const { city, era } = getWorld(game.slug);

  return (
    <>
      <ArchiveHeader currentGame={game.slug} onGamePage />
      <main id="main" tabIndex={-1} className="page-wrap world-page" data-game={game.slug}>
        <header className="world-banner world-banner--game">
          <WorldScene world={game.slug} variant="hero" eager />
          <div className="shell receiver-layout">
            <div className="world-game-title">
              <p className="world-location">{city} · {era}</p>
              <h1 className="page-title">{game.game.name}</h1>
              <p className="world-summary">{summary(game)}</p>
              <div className="world-actions">
                <a href="#releases">Release history</a>
                <Link prefetch={false} href={searchHref({ game: game.slug })}>Search this game</Link>
              </div>
            </div>
            <RadioReceiver games={[game]} />
          </div>
        </header>
        <div className="shell world-content">
          <section aria-labelledby="stations-heading">
            <div className="world-section-heading">
              <h2 id="stations-heading" className="section-title">Station presets</h2>
              {game.game.modes.length > 1 ? (
                <nav className="world-modes" aria-label="Search by game mode">
                  {game.game.modes.map((mode) => (
                    <Link key={mode.id} prefetch={false} href={searchHref({ game: game.slug, mode: mode.id })}>
                      {mode.name}
                    </Link>
                  ))}
                </nav>
              ) : null}
            </div>
            <WorldPresets game={game} />
          </section>
          <section id="releases" className="world-releases" aria-labelledby="releases-heading">
            <h2 id="releases-heading" className="section-title">Release history</h2>
            <ReleaseHistory game={game} />
          </section>
        </div>
      </main>
    </>
  );
}
