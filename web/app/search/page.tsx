import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArchiveHeader } from "@/components/archive-header";
import { TrackSearch, type SearchGameOption } from "@/components/track-search";
import { searchableSongCount, songCountForGame } from "@/lib/search-index.server";
import { getArchive, type GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Find a track",
  description: "Search GTA radio tracklists by song title or artist and jump to the station and playlist that play it.",
};

/** Rendered into the static HTML; replaced once the search script runs. */
function SearchFallback({ games }: { games: GameView[] }) {
  return (
    <div className="search">
      <form className="search-form" role="search" action={searchHref()} method="get">
        <div className="field field--query">
          <label htmlFor="search-q-static">Track or artist</label>
          <input id="search-q-static" name="q" type="search" className="input" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="search-game-static">Game</label>
          <select id="search-game-static" name="game" className="select" defaultValue="">
            <option value="">All games</option>
            {games.map((game) => (
              <option key={game.slug} value={game.game.id}>
                {game.game.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field field--submit">
          <button type="submit" className="button">
            Search
          </button>
        </div>
      </form>
      <div className="search-results">
        <noscript>
          <p className="empty-note__text">Search needs JavaScript. Browse the stations by game instead.</p>
        </noscript>
      </div>
    </div>
  );
}

export default function SearchPage() {
  const { games } = getArchive();
  const recordingCount = searchableSongCount();
  const options: SearchGameOption[] = games.map((game) => ({
    id: game.game.id,
    name: game.game.name,
    modes: game.game.modes.map(({ id, name }) => ({ id, name })),
    songCount: songCountForGame(game.game.id),
  }));

  return (
    <>
      <ArchiveHeader onSearchPage />
      <main id="main" tabIndex={-1} className="shell page">
        <div className="page-intro">
          <h1 className="page-title">Find a track</h1>
        </div>
        <div className="split split--search">
          <div className="split__main">
            <Suspense fallback={<SearchFallback games={games} />}>
              <TrackSearch games={options} recordingCount={recordingCount} />
            </Suspense>
          </div>
          <nav aria-labelledby="browse-heading" className="split__side browse">
            <h2 id="browse-heading" className="side-title">
              Browse by game
            </h2>
            <ul>
              {games.map((game) => (
                <li key={game.slug}>
                  <Link prefetch={false} href={game.href}>
                    <span className="browse__name">{game.game.name}</span>
                    <span className="browse__meta">
                      {game.launchYear}, {plural(game.stations.length, "station")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </main>
    </>
  );
}
