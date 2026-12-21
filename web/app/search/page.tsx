import { searchHref } from "@/lib/routes";
import { Suspense } from "react";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/seo";
import { ArchiveHeader } from "@/components/archive-header";
import { TrackSearch, type SearchGameOption } from "@/components/track-search";
import { searchableSongCount, songCountForGame, songCountForMode } from "@/lib/search-index.server";
import { getArchive } from "@/lib/catalog.server";
import { BrowseGames } from "@/components/world-directory";

export const metadata = pageMetadata(
  searchHref(),
  "Find a GTA Radio Song by Artist or Title",
  "Search GTA radio tracklists by song title or artist and jump to the station and playlist that play it.",
);

/**
 * Rendered into the static HTML and replaced once the search script runs.
 *
 * An inert copy of the form built from the same classes reserves the form's real size
 * at every width, and the results area keeps its minimum height, so nothing below moves when the
 * live form replaces it. Without JavaScript the copy is hidden and a message takes its place,
 * pointing readers to the game list instead of a form that cannot search.
 */
function SearchFallback() {
  return (
    <div className="search search--fallback">
      <div className="search-form search-form--placeholder js-reserve" aria-hidden="true" inert>
        <div className="field field--query">
          <span className="field__label">Track or artist</span>
          <span className="input" />
        </div>
        <div className="field field--game">
          <span className="field__label">Game</span>
          <span className="select" />
        </div>
        {/* Shown before hydration only when the address selects a game that has modes. */}
        <div className="field field--mode field--mode-reserve">
          <span className="field__label">Mode</span>
          <span className="select" />
        </div>
        <div className="field field--submit">
          <span className="button">Search</span>
        </div>
      </div>
      <div className="search-results js-reserve" />
      <noscript>
        <div className="search__nojs">
          <p className="empty-note__text">
            Track search needs JavaScript. Use <a href="#browse-heading">Browse by game</a> to find a station instead.
          </p>
        </div>
      </noscript>
    </div>
  );
}

export default function SearchPage() {
  const { games } = getArchive();
  const recordingCount = searchableSongCount();
  const gamesWithModes = games.filter((game) => game.game.modes.length > 1).map((game) => game.game.id);
  const options: SearchGameOption[] = games.map((game) => ({
    id: game.game.id,
    name: game.game.name,
    shortName: game.shortName,
    href: game.href,
    modes: game.game.modes.map(({ id, name }) => ({
      id,
      name,
      songCount: songCountForMode(game.game.id, id),
      stations: game.stations
        .filter((station) => station.station.modeIds.includes(id))
        .map((station) => ({
          name: station.station.name,
          slug: station.slug,
          logo: station.logo,
          kind: station.station.kind,
          musicStyle: station.station.musicStyle,
          href: station.href,
        })),
    })),
    songCount: songCountForGame(game.game.id),
  }));

  return (
    <>
      <StructuredData trail={[{ name: "Find a track", href: searchHref() }]} />
      <ArchiveHeader onSearchPage />
      <main id="main" tabIndex={-1} className="page-wrap page--search">
        {/* Match the mode selector in the static form to the game in the URL. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(${JSON.stringify(gamesWithModes)}.includes(new URLSearchParams(location.search).get("game")))document.documentElement.classList.add("has-mode");`,
          }}
        />
        <div className="page-banner page-banner--compact page-banner--search">
          <div className="shell page-intro page-intro--search">
            <h1 className="page-title">Find a track</h1>
            <p className="lede">
              Search by song or artist to find the station, game and edition.
            </p>
          </div>
        </div>
        <div className="shell page">
          <div className="split split--search">
            <div className="split__main">
              <Suspense fallback={<SearchFallback />}>
                <TrackSearch games={options} recordingCount={recordingCount} />
              </Suspense>
            </div>
            <BrowseGames games={games} />
          </div>
        </div>
      </main>
    </>
  );
}
