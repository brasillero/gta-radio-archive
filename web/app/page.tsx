import { RadioReceiver } from "@/components/radio-receiver";
import { WorldScene } from "@/components/world-scenes";
import { WorldDirectory } from "@/components/world-directory";
import { searchableSongCount } from "@/lib/search-index.server";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { searchHref } from "@/lib/routes";

export default function HomePage() {
  const { games } = getArchive();
  return (
    <main id="main" tabIndex={-1} className="home-main">
      <header className="home-hero">
        <div className="home-horizon" aria-hidden="true">
          {games.map((game) => (
            <WorldScene key={game.slug} world={game.slug} variant="horizon" eager={game.slug === "gta-iv"} />
          ))}
        </div>
        <div className="shell home-top">
          <div className="home-top__intro">
            <h1 className="home-title">GTA Radio Archive</h1>
            <p className="lede">Tune into five games and explore their radio stations and setlists.</p>
          </div>
          <form className="quick-search js-only" role="search" action={searchHref()} method="get">
            <label htmlFor="home-search" className="quick-search__label">Find a track</label>
            <div className="quick-search__row">
              <input
                id="home-search" name="q" type="search" className="input"
                placeholder="Song title or artist" autoComplete="off" spellCheck={false}
                aria-describedby="home-search-hint"
              />
              <button type="submit" className="button">Search</button>
            </div>
            <p id="home-search-hint" className="quick-search__hint">
              Search {plural(searchableSongCount(), "song")} by title or artist.
            </p>
          </form>
        </div>
        <div className="shell home-receiver"><RadioReceiver games={games} /></div>
      </header>
      <div className="shell home-directory"><WorldDirectory games={games} /></div>
    </main>
  );
}
