import Link from "next/link";
import { BrandEmblem } from "@/components/broadcast-graphics";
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
        <Link href={homeHref()} className="wordmark">
          <BrandEmblem />
          <span>GTA Radio Archive</span>
        </Link>
        <nav aria-label="Games" className="preset-strip">
          <ul>
            {games.map((game) => {
              const current = game.slug === currentGame;
              return (
                <li key={game.slug}>
                  <Link
                    href={game.href}
                    className="preset-strip__key"
                    data-game={game.slug}
                    aria-current={current ? (onGamePage ? "page" : "true") : undefined}
                    title={game.game.name}
                  >
                    {/* The full label; very narrow headers show the short one, keeping the full name for screen readers. */}
                    <span className="preset-strip__long">{game.shortName}</span>
                    <span className="preset-strip__short" aria-hidden="true">{shortKey(game.shortName)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          href={searchHref()}
          className="site-header__search"
          aria-current={onSearchPage ? "page" : undefined}
        >
          <span className="site-header__search-text">Find a track</span>
        </Link>
      </div>
    </header>
  );
}

/** "GTA III" → "III", "Vice City" → "VC", "San Andreas" → "SA". */
function shortKey(name: string) {
  if (name === "Vice City") return "VC";
  if (name === "San Andreas") return "SA";
  return name.replace(/^GTA /, "");
}
