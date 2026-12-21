"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect } from "react";
import { homeHref, searchHref } from "@/lib/routes";
import { BrandEmblem } from "./broadcast-graphics";
import { Icon } from "./icon";
import { ProjectLinks } from "./project-links";

export function ArchiveHeader({ currentGame, onSearchPage = false }: { currentGame?: string; onSearchPage?: boolean }) {
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [contenteditable]")) return;
      const field = document.querySelector<HTMLInputElement>(onSearchPage ? "#search-q" : "#quick-search");
      if (field && field.clientWidth) {
        event.preventDefault();
        field.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [onSearchPage]);

  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <Link href={homeHref()} className="wordmark">
          <BrandEmblem />
          <span>GTA Radio <span>Archive</span></span>
        </Link>
        <nav aria-label="Main">
          <Link href={homeHref()} aria-current={!currentGame && !onSearchPage ? "page" : undefined}>
            <Icon name="radio" /> Radio
          </Link>
          <Link href="/#games" aria-current={currentGame ? "true" : undefined}>
            <Icon name="games" size={18} /> Games
          </Link>
        </nav>
        <div className="site-header__actions">
          {!onSearchPage && (
            <Form action={searchHref()} className="quick-search js-only" role="search">
              <button type="submit" aria-label="Find a track"><Icon name="search" /></button>
              <input id="quick-search" name="q" type="search" aria-label="Track or artist"
                placeholder="Search tracks or artists" autoComplete="off" spellCheck={false} />
              <kbd>/</kbd>
            </Form>
          )}
          <Link href={searchHref()} aria-current={onSearchPage ? "page" : undefined} className="search-link js-only" aria-label="Find a track">
            <Icon name="search" /><span>Find a track</span>
          </Link>
          <ProjectLinks />
        </div>
      </div>
    </header>
  );
}
