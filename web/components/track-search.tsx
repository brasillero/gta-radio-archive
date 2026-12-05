"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { formatDate, formatList, plural } from "@/lib/format";
import { SEARCH_INDEX_PATH, searchHref } from "@/lib/routes";
import { isSearchIndex, prepareIndex, search, type PreparedIndex, type SearchFilters } from "@/lib/search";

export interface SearchGameOption {
  id: string;
  name: string;
  modes: { id: string; name: string }[];
}

interface TrackSearchProps {
  games: SearchGameOption[];
  recordingCount: number;
}

type IndexState = { status: "loading" } | { status: "error" } | { status: "ready"; prepared: PreparedIndex };

const PAGE_SIZE = 25;

function filtersFrom(params: URLSearchParams, games: SearchGameOption[]): SearchFilters {
  const q = params.get("q") ?? "";
  const game = games.find((option) => option.id === params.get("game"));
  const mode = game?.modes.find((option) => option.id === params.get("mode"));
  return { q, game: game?.id ?? "", mode: game && game.modes.length > 1 && mode ? mode.id : "" };
}

export function TrackSearch({ games, recordingCount }: TrackSearchProps) {
  const params = useSearchParams();
  const paramString = params.toString();

  const [filters, setFilters] = useState<SearchFilters>(() => filtersFrom(new URLSearchParams(paramString), games));
  // The params last seen from the router, and the params this component last wrote itself.
  const [observedParams, setObservedParams] = useState(paramString);
  const [writtenParams, setWrittenParams] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [indexState, setIndexState] = useState<IndexState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const statusRef = useRef<HTMLParagraphElement>(null);

  // Links such as "Find a track" or the example queries change the URL from outside the form;
  // changes this component wrote with replaceState arrive here too and must not reset the inputs.
  if (paramString !== observedParams) {
    setObservedParams(paramString);
    if (paramString !== writtenParams) {
      setFilters(filtersFrom(new URLSearchParams(paramString), games));
      setLimit(PAGE_SIZE);
    }
  }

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

  const results = useMemo(
    () => (indexState.status === "ready" ? search(indexState.prepared, filters) : []),
    [indexState, filters],
  );

  const selectedGame = games.find((game) => game.id === filters.game);
  const showModes = (selectedGame?.modes.length ?? 0) > 1;
  const hasQuery = filters.q.trim().length > 0;
  const hasFilters = filters.game !== "";

  function update(next: SearchFilters) {
    setFilters(next);
    setLimit(PAGE_SIZE);
    const href = searchHref({ q: next.q.trim() ? next.q : undefined, game: next.game, mode: next.mode });
    const nextParams = href.includes("?") ? href.slice(href.indexOf("?") + 1) : "";
    setWrittenParams(nextParams);
    window.history.replaceState(window.history.state, "", href);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update(filters);
    statusRef.current?.focus();
  }

  function retry() {
    setIndexState({ status: "loading" });
    setAttempt((count) => count + 1);
  }

  let status = "";
  if (hasQuery && indexState.status === "loading") status = "Loading the track index.";
  else if (hasQuery && indexState.status === "ready") {
    status = results.length > 0 ? `${plural(results.length, "track")} found` : "No tracks found.";
  }

  const visible = results.slice(0, limit);
  // The empty-state message below says the same thing visibly, so the status line is only announced.
  const noResults = hasQuery && indexState.status === "ready" && results.length === 0;

  return (
    <div className="search">
      <form className="search-form" role="search" onSubmit={onSubmit} action={searchHref()} method="get">
        <div className="field field--query">
          <label htmlFor="search-q">Track or artist</label>
          <input
            id="search-q"
            name="q"
            type="search"
            className="input"
            autoComplete="off"
            spellCheck={false}
            value={filters.q}
            onChange={(event) => update({ ...filters, q: event.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="search-game">Game</label>
          <select
            id="search-game"
            name="game"
            className="select"
            value={filters.game}
            onChange={(event) => update({ ...filters, game: event.target.value, mode: "" })}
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
          <div className="field">
            <label htmlFor="search-mode">Mode</label>
            <select
              id="search-mode"
              name="mode"
              className="select"
              value={filters.mode}
              onChange={(event) => update({ ...filters, mode: event.target.value })}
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
        <p
          ref={statusRef}
          tabIndex={-1}
          className={noResults ? "search-status visually-hidden" : "search-status"}
          role="status"
          aria-live="polite"
        >
          {status}
        </p>

        {indexState.status === "error" ? (
          <div className="empty-note" role="alert">
            <p className="empty-note__text">The track index did not load. Check your connection and try again.</p>
            <button type="button" className="button button--quiet" onClick={retry}>
              Retry
            </button>
          </div>
        ) : null}

        {!hasQuery && indexState.status !== "error" ? (
          <div className="search-hint">
            <p>Search {plural(recordingCount, "recording")} by song title or artist.</p>
            <p>
              Try <Link href={searchHref({ q: "Tainted Love" })}>Tainted Love</Link> or{" "}
              <Link href={searchHref({ q: "Bob Marley" })}>Bob Marley</Link>.
            </p>
          </div>
        ) : null}

        {noResults ? (
          <div className="empty-note">
            <p className="empty-note__text">
              No tracks found. Try a different title or artist{hasFilters ? ", or clear the filters" : ""}.
            </p>
            {hasFilters ? (
              <button type="button" className="button button--quiet" onClick={() => update({ ...filters, game: "", mode: "" })}>
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {visible.length > 0 ? (
          <ol className="results">
            {visible.map((result) => (
              <li key={result.key} className="result">
                <div className="result__track">
                  <h2 className="result__title">{result.title}</h2>
                  <p className="result__artist">{result.artist}</p>
                </div>
                <ul className="result__appearances">
                  {result.appearances.map((hit) => (
                    <li key={hit.key}>
                      <Link href={hit.href} className="hit">
                        <span className="hit__station">{hit.stationName}</span>
                        <span className="hit__game">
                          <span className="visually-hidden">{hit.gameName}</span>
                          <span aria-hidden="true">{hit.gameShortName}</span>
                          {hit.modeNames.length > 0 ? <span className="hit__sub">{formatList(hit.modeNames)}</span> : null}
                        </span>
                        <span className="hit__playlist">
                          {hit.playlistLabel}
                          {hit.mix ? <span className="hit__sub">{hit.mix}</span> : null}
                        </span>
                        <span className="hit__when">
                          <span className="hit__position">Track {hit.position}</span>
                          <span className="hit__sub">{formatDate(hit.date)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : null}

        {results.length > visible.length ? (
          <p className="show-more">
            <button type="button" className="button button--quiet" onClick={() => setLimit((count) => count + PAGE_SIZE)}>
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
