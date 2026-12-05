import Link from "next/link";
import { getArchive } from "@/lib/catalog.server";
import { homeHref, searchHref } from "@/lib/routes";

interface ArchiveHeaderProps {
  /** Game whose preset is lit in the strip. */
  currentGame?: string;
  /** True on the game page itself, false on pages inside it. */
  onGamePage?: boolean;
  onSearchPage?: boolean;
}

/** Header for every page except the home page, which opens with the full preset bank instead. */
export function ArchiveHeader({ currentGame, onGamePage = false, onSearchPage = false }: ArchiveHeaderProps) {
  const { games } = getArchive();
  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <Link prefetch={false} href={homeHref()} className="wordmark">
          GTA Radio Archive
        </Link>
        <nav aria-label="Games" className="preset-strip">
          <ul>
            {games.map((game) => {
              const current = game.slug === currentGame;
              return (
                <li key={game.slug}>
                  <Link prefetch={false}
                    href={game.href}
                    className="preset-strip__key"
                    aria-current={current ? (onGamePage ? "page" : "true") : undefined}
                  >
                    <span className="visually-hidden">{game.game.name}</span>
                    <span aria-hidden="true">{game.shortName}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link prefetch={false} href={searchHref()} className="site-header__search" aria-current={onSearchPage ? "page" : undefined}>
          Find a track
        </Link>
      </div>
    </header>
  );
}
