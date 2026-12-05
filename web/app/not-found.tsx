import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";
import { getArchive } from "@/lib/catalog.server";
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
        <div className="page-intro">
          <h1 className="page-title">Page not found</h1>
          <p className="lede">This address does not match a game, station or page in the archive.</p>
        </div>
        <div className="not-found">
          <p>
            <Link href={searchHref()} className="button">
              Find a track
            </Link>
          </p>
          <h2 className="side-title">Browse a game</h2>
          <ul className="not-found__games">
            {games.map((game) => (
              <li key={game.slug}>
                <Link href={game.href}>{game.game.name}</Link>
              </li>
            ))}
          </ul>
          <p>
            <Link href={homeHref()}>Go to the home page</Link>
          </p>
        </div>
      </main>
    </>
  );
}
