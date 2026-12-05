import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";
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
      <main id="main" tabIndex={-1} className="shell page">
        <div className="split split--recovery">
          <div className="split__main">
            <h1 className="page-title">Page not found</h1>
            <p className="lede">
              This address does not match a game, station or page in the archive. Search for a track, or pick a game
              to browse its stations.
            </p>
            <p className="not-found__home">
              <Link prefetch={false} href={searchHref()} className="button">
                Find a track
              </Link>
            </p>
            <p className="not-found__home">
              <Link prefetch={false} href={homeHref()}>Go to the home page</Link>
            </p>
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
