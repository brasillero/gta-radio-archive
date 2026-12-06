import { BrandEmblem, Skyline } from "@/components/broadcast-graphics";
import { PresetBank } from "@/components/preset-bank";
import { searchableSongCount } from "@/lib/search-index.server";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";

export default function HomePage() {
  const { games } = getArchive();
  const recordingCount = searchableSongCount();
  const stationCount = games.reduce((total, game) => total + game.stations.length, 0);
  const playlistCount = games.reduce((total, game) => total + game.playlistCount, 0);

  return (
    <>
      <header className="home-hero">
        <div className="shell home-top">
          <div className="home-top__intro">
            <div className="home-brand-row">
              <BrandEmblem />
              <span className="home-brand-span" aria-hidden="true">
                {games[0]?.launchYear}–{games.at(-1)?.launchYear} Broadcast Catalog
              </span>
            </div>
            <h1 className="home-title">GTA Radio Archive</h1>
            <p className="lede">
              Every radio station from Grand Theft Auto III to Grand Theft Auto V, with ordered tracklists and the
              editions that added or cut each song.
            </p>
            <dl className="home-stats" aria-label="Archive totals">
              <div>
                <dt>Games</dt>
                <dd>{games.length}</dd>
              </div>
              <div>
                <dt>Stations</dt>
                <dd>{stationCount}</dd>
              </div>
              <div>
                <dt>Playlists</dt>
                <dd>{playlistCount.toLocaleString("en-US")}</dd>
              </div>
            </dl>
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
                placeholder="Song title or artist"
                autoComplete="off"
                spellCheck={false}
                aria-describedby="home-search-hint"
              />
              <button type="submit" className="button">
                Search
              </button>
            </div>
            <p id="home-search-hint" className="quick-search__hint">
              Search {plural(recordingCount, "song")} by title or artist.
            </p>
          </form>
        </div>
        <Skyline />
      </header>
      <main id="main" tabIndex={-1} className="shell home-main">
        <PresetBank games={games} />
      </main>
    </>
  );
}
