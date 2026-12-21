import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";
import { getArchive } from "@/lib/catalog.server";
import { BrowseGames } from "@/components/world-directory";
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
          </div>
        </div>
        <div className="shell page page--recovery">
          <div className="recovery">
            <div className="recovery__actions">
              <p className="recovery__copy">Search for a track by title or artist, or pick a game to browse its stations.</p>
              <div className="not-found__actions">
                <Link href={searchHref()} className="button">
                  Find a track
                </Link>
                <Link href={homeHref()} className="button button--quiet">
                  Home
                </Link>
              </div>
            </div>
            <BrowseGames games={games} />
          </div>
        </div>
      </main>
    </>
  );
}
