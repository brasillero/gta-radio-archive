import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";
import { OffAirDial } from "@/components/broadcast-graphics";
import { getArchive } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { homeHref, searchHref } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Page not found",
};

/** A station badge for a frequency nobody broadcasts on: "404" over a line of static. */
function OffAirMark() {
  return (
    <span className="station-mark station-mark--lg station-mark--ink off-air-mark" aria-hidden="true">
      <svg className="station-mark__art" viewBox="0 0 64 64" focusable="false">
        <polyline
          points="4,22 12,22 15,14 19,30 23,18 27,26 31,22 40,22 43,12 47,32 51,20 55,24 60,22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
          opacity="0.45"
        />
      </svg>
      <span className="station-mark__unit">FM</span>
      <span className="station-mark__band">
        <span className="station-mark__code">404</span>
      </span>
    </span>
  );
}

export default function NotFound() {
  const { games } = getArchive();
  return (
    <>
      <ArchiveHeader />
      <main id="main" tabIndex={-1} className="page-wrap">
        <div className="page-banner page-banner--dial page-banner--off-air">
          <div className="shell page-intro page-intro--compact">
            <div className="station-hero station-hero--off-air">
              <OffAirMark />
              <div className="station-hero__copy">
                <h1 className="page-title">Page not found</h1>
                <p className="lede">This address does not match a game, station or page in the archive.</p>
              </div>
            </div>
            <div className="page-banner__dial">
              <OffAirDial />
            </div>
          </div>
        </div>
        <div className="shell page page--recovery">
          <div className="recovery">
            <div className="recovery__actions">
              <p className="recovery__copy">Search for a track by title or artist, or pick a game to browse its stations.</p>
              <div className="not-found__actions">
                <Link prefetch={false} href={searchHref()} className="button">
                  Find a track
                </Link>
                <Link prefetch={false} href={homeHref()} className="button button--quiet">
                  Home
                </Link>
              </div>
            </div>
            <nav aria-labelledby="browse-heading" className="browse recovery__browse">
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
