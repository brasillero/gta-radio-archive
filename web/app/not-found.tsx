import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";
import { FrequencyRule, OffAirDial } from "@/components/broadcast-graphics";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { homeHref, searchHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  const { games } = getArchive();
  return (
    <>
      <ArchiveHeader />
      <main id="main" tabIndex={-1} className="page-wrap">
        <div className="page-banner page-banner--compact">
          <div className="shell page-intro page-intro--compact">
            <h1 className="page-title">Page not found</h1>
            <p className="lede">
              This address does not match a game, station or page in the archive.
            </p>
          </div>
          <div className="page-banner__rule">
            <div className="shell">
              <FrequencyRule />
            </div>
          </div>
        </div>
        <div className="shell page">
          <div className="split split--recovery">
            <div className="split__main recovery-card">
              <OffAirDial />
              <p className="recovery-card__copy">
                Search for a track by title or artist, or pick a game from the directory to browse its stations.
              </p>
              <div className="not-found__actions">
                <Link prefetch={false} href={searchHref()} className="button">
                  Find a track
                </Link>
                <Link prefetch={false} href={homeHref()} className="button button--quiet">
                  Go to the home page
                </Link>
              </div>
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
                        <span className="browse__name">{game.game.name}</span>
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
