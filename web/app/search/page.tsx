import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArchiveHeader } from "@/components/archive-header";
import { FrequencyRule } from "@/components/broadcast-graphics";
import { TrackSearch, type SearchGameOption } from "@/components/track-search";
import { searchableSongCount, songCountForGame, songCountForMode } from "@/lib/search-index.server";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";

export const metadata: Metadata = {
  title: "Find a track",
  description: "Search GTA radio tracklists by song title or artist and jump to the station and playlist that play it.",
};

/**
 * Rendered into the static HTML and replaced once the search script runs.
 *
 * An invisible, inert copy of the form built from the same classes reserves the form's real size
 * at every width, and the results area keeps its minimum height, so nothing below moves when the
 * live form replaces it. Without JavaScript the copy stays hidden and a message covers its space,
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
          kind: station.station.kind,
          musicStyle: station.station.musicStyle,
          href: station.href,
        })),
    })),
    songCount: songCountForGame(game.game.id),
  }));

  return (
    <>
      <ArchiveHeader onSearchPage />
      <main id="main" tabIndex={-1} className="page-wrap page--search">
        {/*
          Runs before the results area renders: with a query or filters in the address, room is
          reserved for the results (and the Mode field a filter can add), so nothing below them
          moves. A plain empty search reserves only the hint's height.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'var p=new URLSearchParams(location.search),c=document.documentElement.classList;' +
              'if(p.get("q")||p.get("game")||p.get("mode"))c.add("has-query");' +
              `if(${JSON.stringify(gamesWithModes)}.indexOf(p.get("game"))>=0)c.add("has-mode");` +
              'if(p.get("mode")&&!p.get("q"))c.add("has-mode-list");',
          }}
        />
        <div className="page-banner page-banner--compact page-banner--search">
          <div className="shell page-intro page-intro--search">
            <h1 className="page-title">Find a track</h1>
            <p className="lede">
              Look up any song by title or artist and see every station, edition and playlist that plays it.
            </p>
          </div>
          <div className="page-banner__rule">
            <div className="shell">
              <FrequencyRule />
            </div>
          </div>
        </div>
        <div className="shell page">
          <div className="split split--search">
            <div className="split__main">
              <Suspense fallback={<SearchFallback />}>
                <TrackSearch games={options} recordingCount={recordingCount} />
              </Suspense>
            </div>
            <nav aria-labelledby="browse-heading" className="split__side browse">
              <h2 id="browse-heading" className="side-title">
                Browse by game
              </h2>
              <ul>
                {games.map((game, index) => (
                  <li key={game.slug}>
                    <Link prefetch={false} href={game.href}>
                      <span className="browse__index" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className="browse__copy">
                        <span className="browse__name">
                          {game.title.series ? <span className="browse__series">{game.title.series} </span> : null}
                          <span className="browse__distinct">{game.title.distinct}</span>
                        </span>
                        <span className="browse__meta">
                          {game.launchYear}, {plural(game.stations.length, "station")}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </main>
    </>
  );
}
