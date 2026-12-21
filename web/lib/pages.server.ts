import "server-only";
import { getArchive, type GameView, type StationView } from "./catalog.server";
import { homeHref, searchHref } from "./routes";

export type ArchivePage =
  | { kind: "home" | "search"; href: string }
  | { kind: "game"; href: string; game: GameView }
  | { kind: "station"; href: string; game: GameView; station: StationView };

// Only canonical pages belong in the sitemap and need their own social image.
export function archivePages(): ArchivePage[] {
  const pages: ArchivePage[] = [
    { kind: "home", href: homeHref() },
    { kind: "search", href: searchHref() },
  ];
  for (const game of getArchive().games) {
    pages.push({ kind: "game", href: game.href, game });
    for (const station of game.stations) pages.push({ kind: "station", href: station.href, game, station });
  }
  return pages;
}
