import { PresetBank } from "@/components/preset-bank";
import { searchableSongCount } from "@/lib/search-index.server";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";

export default function HomePage() {
  const { games } = getArchive();
  const recordingCount = searchableSongCount();
  const stationCount = games.reduce((total, game) => total + game.stations.length, 0);
  return (
    <>
      <header className="shell home-top">
        <div className="home-top__intro">
          <h1 className="home-title">GTA Radio Archive</h1>
          <p className="lede">
            Every radio station from Grand Theft Auto III to Grand Theft Auto V, with ordered tracklists and the
            editions that added or cut each song.
          </p>
        </div>
        <noscript>
          <p className="quick-search quick-search__nojs">
            Track search needs JavaScript. Pick a game from the <a href="#preset-heading">presets below</a> to browse
            its stations.
          </p>
        </noscript>
        <form className="quick-search js-only" role="search" action={searchHref()} method="get">
          <label htmlFor="home-search" className="quick-search__label">
            Find a track
          </label>
          <div className="quick-search__row">
            <input
              id="home-search"
              name="q"
              type="search"
              className="input"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="home-search-hint"
            />
            <button type="submit" className="button">
              Search
            </button>
          </div>
          <p id="home-search-hint" className="quick-search__hint">
            Song title or artist, across {plural(recordingCount, "song")} on {plural(stationCount, "station")}.
          </p>
        </form>
      </header>
      <main id="main" tabIndex={-1} className="shell home-main">
        <PresetBank games={games} />
      </main>
    </>
  );
}
