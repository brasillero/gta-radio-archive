"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Station } from "../../src/catalog";
import { OffAirDial } from "@/components/broadcast-graphics";
import { StationLogo } from "@/components/station-logo";
import { formatDate, formatList, plural } from "@/lib/format";
import { SEARCH_INDEX_PATH, searchHref } from "@/lib/routes";
import type { StationLogo as Logo } from "@/lib/station-logo";
import { isSearchIndex, prepareIndex, search, type PreparedIndex, type SearchFilters } from "@/lib/search";

export interface SearchGameOption {
  id: string;
  name: string;
  shortName: string;
  href: string;
  modes: {
    id: string;
    name: string;
    songCount: number;
    /** The stations that play in this mode, listed when the mode is chosen without a query. */
    stations: { name: string; slug: string; logo: Logo | null; kind: Station["kind"]; musicStyle: string; href: string }[];
  }[];
  songCount: number;
}

type FocusTarget = { kind: "results" } | { kind: "game" } | { kind: "retry" } | { kind: "more"; index: number };

interface TrackSearchProps {
  games: SearchGameOption[];
  recordingCount: number;
}

type IndexState = { status: "loading" } | { status: "error" } | { status: "ready"; prepared: PreparedIndex };

const PAGE_SIZE = 25;

/** A mode name without the game's short name it repeats: "GTA IV Story Mode" gives "Story Mode". */
function modeLabel(mode: string, game: SearchGameOption): string {
  return mode.startsWith(`${game.shortName} `) ? mode.slice(game.shortName.length + 1) : mode;
}

/** The query as quoted in the no-results dial, cut to fit the dial. */
function shortQuery(query: string): string {
  const text = query.trim();
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
}

function filtersFrom(paramString: string, games: SearchGameOption[]): SearchFilters {
  const params = new URLSearchParams(paramString);
  const q = params.get("q") ?? "";
  const game = games.find((option) => option.id === params.get("game"));
  const mode = game?.modes.find((option) => option.id === params.get("mode"));
  return { q, game: game?.id ?? "", mode: game && game.modes.length > 1 && mode ? mode.id : "" };
}

function hrefFor(filters: SearchFilters): string {
  return searchHref({ q: filters.q || undefined, game: filters.game, mode: filters.mode });
}

function paramsOf(href: string): string {
  const at = href.indexOf("?");
  return at < 0 ? "" : href.slice(at + 1);
}

export function TrackSearch({ games, recordingCount }: TrackSearchProps) {
  // The URL is the source of truth for the query and filters. Only the text being typed is
  // held locally, and it is replaced whenever the URL changes from outside the input
  // (Back, Forward, or a link to another query).
  const paramString = useSearchParams().toString();
  const filters = useMemo(() => filtersFrom(paramString, games), [paramString, games]);
  const [draft, setDraft] = useState(filters.q);
  // URLs this component wrote that useSearchParams has not reported yet, oldest first.
  const [pending, setPending] = useState<string[]>([]);
  const [observedParams, setObservedParams] = useState(paramString);
  if (paramString !== observedParams) {
    setObservedParams(paramString);
    const at = pending.indexOf(paramString);
    if (paramString === pending.at(-1)) {
      // The router caught up with our latest write.
      setPending([]);
    } else if (at >= 0) {
      // An older write of ours arriving after newer keystrokes; the input already holds newer text.
      setPending(pending.slice(at + 1));
    } else {
      // Back, Forward or a link changed the URL: the URL wins.
      setPending([]);
      if (filters.q !== draft) setDraft(filters.q);
    }
  }
  // Filters as last written to the address bar, which may be ahead of useSearchParams for a moment.
  const latest = useMemo(() => {
    const last = pending.at(-1);
    return last === undefined ? filters : filtersFrom(last, games);
  }, [pending, filters, games]);

  const [more, setMore] = useState({ params: paramString, limit: PAGE_SIZE });
  const limit = more.params === paramString ? more.limit : PAGE_SIZE;

  const [indexState, setIndexState] = useState<IndexState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const queryRef = useRef<HTMLInputElement>(null);
  const gameRef = useRef<HTMLSelectElement>(null);
  const errorRef = useRef<HTMLHeadingElement>(null);
  const resultsRef = useRef<HTMLOListElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(SEARCH_INDEX_PATH)
      .then((response) => {
        if (!response.ok) throw new Error(`Search index request failed with ${response.status}`);
        return response.json();
      })
      .then((data: unknown) => {
        if (!isSearchIndex(data)) throw new Error("Search index has an unexpected shape");
        if (!cancelled) setIndexState({ status: "ready", prepared: prepareIndex(data) });
      })
      .catch(() => {
        if (!cancelled) setIndexState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);


  // Focus requests wait for the render that shows their target.
  useEffect(() => {
    const target = pendingFocus.current;
    if (focusRequest === 0 || !target) return;
    let element: HTMLElement | null = null;
    if (target.kind === "results") element = headingRef.current;
    else if (target.kind === "game") element = gameRef.current;
    else if (target.kind === "more") {
      // The first result that "Show more" revealed: its first station link.
      element = resultsRef.current?.children.item(target.index)?.querySelector<HTMLElement>("a") ?? null;
    } else if (indexState.status !== "loading") {
      // After a retry settles: the results heading, the error heading, or the query field.
      element = headingRef.current ?? errorRef.current ?? queryRef.current;
    }
    if (element) {
      element.focus();
      pendingFocus.current = null;
    }
  });

  /**
   * Writes filters to the address bar. Next.js integrates replaceState into its router when the
   * state argument is null, and useSearchParams follows in a transition.
   */
  function writeUrl(next: SearchFilters) {
    const href = hrefFor(next);
    setPending((list) => [...list, paramsOf(href)]);
    window.history.replaceState(null, "", href);
  }

  function requestFocus(target: FocusTarget) {
    pendingFocus.current = target;
    setFocusRequest((count) => count + 1);
  }

  const results = useMemo(
    () => (indexState.status === "ready" ? search(indexState.prepared, filters) : []),
    [indexState, filters],
  );

  const selectedGame = games.find((game) => game.id === latest.game);
  const showModes = (selectedGame?.modes.length ?? 0) > 1;
  const selectedMode = showModes ? selectedGame?.modes.find((mode) => mode.id === latest.mode) : undefined;
  const hasQuery = filters.q.trim().length > 0;
  const hasFilters = filters.game !== "";
  const ready = indexState.status === "ready";
  // Narrow screens: with no results, the five games show inside the panel and the Browse by game
  // card (below the reserved space, off-screen) is hidden, so the games are listed only once.
  const noResults = hasQuery && ready && results.length === 0;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("search-no-results", noResults);
    return () => root.classList.remove("search-no-results");
  }, [noResults]);


  function onQueryChange(value: string) {
    setDraft(value);
    writeUrl({ ...latest, q: value });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hrefFor({ ...latest, q: draft }) !== hrefFor(latest)) writeUrl({ ...latest, q: draft });
    if (draft.trim()) requestFocus({ kind: "results" });
    else queryRef.current?.focus();
  }

  function clearFilters() {
    writeUrl({ q: draft, game: "", mode: "" });
    requestFocus({ kind: "game" });
  }

  function retry() {
    setIndexState({ status: "loading" });
    setAttempt((count) => count + 1);
    requestFocus({ kind: "retry" });
  }

  function showMore() {
    setMore({ params: paramString, limit: limit + PAGE_SIZE });
    requestFocus({ kind: "more", index: limit });
  }

  let summary = "";
  if (hasQuery && indexState.status === "loading") summary = "Loading the track index";
  else if (hasQuery && ready) summary = results.length > 0 ? `${plural(results.length, "track")} found` : "No tracks found";

  const visible = results.slice(0, limit);

  return (
    <div className="search">
      <form className="search-form" role="search" onSubmit={onSubmit} action={searchHref()} method="get">
        <div className="field field--query">
          <label htmlFor="search-q">Track or artist</label>
          <input
            ref={queryRef}
            id="search-q"
            name="q"
            type="search"
            className="input"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>
        <div className="field field--game">
          <label htmlFor="search-game">Game</label>
          <select
            ref={gameRef}
            id="search-game"
            name="game"
            className="select"
            value={latest.game}
            onChange={(event) => writeUrl({ q: draft, game: event.target.value, mode: "" })}
          >
            <option value="">All games</option>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </select>
        </div>
        {showModes && selectedGame ? (
          <div className="field field--mode">
            <label htmlFor="search-mode">Mode</label>
            <select
              id="search-mode"
              name="mode"
              className="select"
              value={latest.mode}
              onChange={(event) => writeUrl({ ...latest, q: draft, mode: event.target.value })}
            >
              <option value="">All modes</option>
              {selectedGame.modes.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="field field--submit">
          <button type="submit" className="button">
            Search
          </button>
        </div>
      </form>

      <div className="search-results">
        {/* Announcements only; the visible heading below carries the same words. */}
        <p className="visually-hidden" role="status" aria-live="polite">
          {summary ? `${summary}.` : ""}
        </p>

        {summary ? (
          <div className="search-heading-row">
            <h2 ref={headingRef} tabIndex={-1} className="search-heading">
              {summary}
            </h2>
            {noResults && hasFilters ? (
              <button type="button" className="button button--quiet" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {/* The index matters only for track queries; a mode's station list needs no index. */}
        {indexState.status === "error" && hasQuery ? (
          <div className="empty-note" role="alert">
            <h2 ref={errorRef} tabIndex={-1} className="search-heading">
              The track index did not load
            </h2>
            <p className="empty-note__text">Check your connection and try again.</p>
            <button type="button" className="button button--quiet" onClick={retry}>
              Retry
            </button>
          </div>
        ) : null}

        {!hasQuery ? (
          <div className="search-hint">
            {selectedGame ? (
              <p>
                {selectedMode
                  ? `Search ${plural(selectedMode.songCount, "song")} in ${selectedGame.name}, ${modeLabel(selectedMode.name, selectedGame)}, by title or artist.`
                  : `Search ${plural(selectedGame.songCount, "song")} in ${selectedGame.name} by title or artist.`}
              </p>
            ) : (
              <>
                <p>Search {plural(recordingCount, "song")} by title or artist.</p>
                <p>
                  Try{" "}
                  <Link prefetch={false} href={searchHref({ q: "Tainted Love" })}>
                    Tainted Love
                  </Link>{" "}
                  or{" "}
                  <Link prefetch={false} href={searchHref({ q: "Bob Marley" })}>
                    Bob Marley
                  </Link>
                  .
                </p>
              </>
            )}
            {/* On narrow screens the game list sits far below; this jumps to it. */}
            <p className="search-hint__jump">
              <a href="#browse-heading">Browse by game</a>
            </p>
          </div>
        ) : null}

        {!hasQuery && selectedGame && selectedMode ? (
          <section className="mode-stations" aria-labelledby="mode-stations-heading">
            <h2 id="mode-stations-heading" className="search-heading">
              {plural(selectedMode.stations.length, "station")} in {modeLabel(selectedMode.name, selectedGame)}
            </h2>
            <ul className="mode-stations__list">
              {selectedMode.stations.map((station) => (
                <li key={station.slug}>
                  <Link prefetch={false} href={station.href} className="mode-stations__link">
                    <StationLogo
                      logo={station.logo}
                      name={station.name}
                      slug={station.slug}
                      kind={station.kind}
                      musicStyle={station.musicStyle}
                      size="sm"
                    />
                    <span className="mode-stations__text">
                      <span className="mode-stations__name">{station.name}</span>
                      <span className="mode-stations__style">{station.musicStyle}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {noResults ? (
          <div className="empty-note empty-note--search">
            {/* Wide screens: the 404's off-air dial, tuned to the query. Decorative. */}
            <div className="no-signal">
              <OffAirDial label={`No signal for “${shortQuery(filters.q)}”`} />
            </div>
            <div className="empty-note__body">
              <p className="empty-note__text">
                Try a different title or artist{hasFilters ? ", or clear the filters" : ""}.
              </p>
              <p className="empty-note__hint">
                Search for just the artist, or one distinctive word from the title
                {hasFilters ? `, or search all games instead of ${selectedGame?.name ?? "one game"}` : ""}.
              </p>
            </div>
            {/* Narrow screens only; wide screens keep the Browse by game card beside the results. */}
            <div className="game-chips">
              <p className="game-chips__label">Or browse by game:</p>
              <ul>
                {games.map((game) => (
                  <li key={game.id}>
                    <Link prefetch={false} href={game.href} title={game.name}>
                      {game.shortName}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {visible.length > 0 ? (
          // Column names for wide screens, where each result is one row of values.
          <div className="results__head" aria-hidden="true">
            <span>Track</span>
            <span className="results__head-hits">
              {/* With the track title above each row (narrower panels), the first column holds both. */}
              <span>
                <span className="results__head-short">Track and station</span>
                <span className="results__head-long">Station</span>
              </span>
              <span>Game and mode</span>
              <span>Playlist</span>
              <span className="results__head-when">Position and release</span>
            </span>
          </div>
        ) : null}
        {visible.length > 0 ? (
          <ol ref={resultsRef} className="results">
            {visible.map((result) => (
              <li key={result.key} className="result">
                <div className="result__track">
                  <h3 className="result__title">{result.title}</h3>
                  <p className="result__artist">{result.artist}</p>
                </div>
                <ul className="result__appearances">
                  {result.appearances.map((hit) => (
                    <li key={hit.key}>
                      {/* A plain link so the station page loads with the track row marked as :target. */}
                      <a href={hit.href} className="hit" data-game={hit.gameId}>
                        <span className="hit__station">
                          <StationLogo
                            logo={hit.stationLogo}
                            name={hit.stationName}
                            slug={hit.stationSlug}
                            kind={hit.stationKind}
                            musicStyle={hit.musicStyle}
                            size="sm"
                          />
                          <span className="hit__station-name">{hit.stationName}</span>
                        </span>
                        <span className="visually-hidden">, </span>
                        <span className="hit__game">
                          <span className="visually-hidden">{hit.gameName}</span>
                          <span aria-hidden="true">{hit.gameShortName}</span>
                          {hit.modeNames.length > 0 ? (
                            <>
                              <span className="visually-hidden">, </span>
                              <span className="hit__sub">{formatList(hit.modeNames)}</span>
                            </>
                          ) : null}
                        </span>
                        <span className="visually-hidden">, </span>
                        <span className="hit__playlist">
                          {hit.playlistLabel}
                          {hit.subtitle ? (
                            <>
                              <span className="visually-hidden">, </span>
                              <span className="hit__sub">{hit.subtitle}</span>
                            </>
                          ) : null}
                        </span>
                        <span className="visually-hidden">, </span>
                        <span className="hit__when">
                          <span className="hit__position">Track {hit.position}</span>
                          <span className="visually-hidden">, </span>
                          <span className="hit__sub">{formatDate(hit.date)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : null}

        {results.length > visible.length ? (
          <p className="show-more">
            <button
              type="button"
              className="button button--quiet"
              onClick={showMore}
            >
              Show more
            </button>
            <span className="show-more__count">
              Showing {visible.length} of {results.length}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
