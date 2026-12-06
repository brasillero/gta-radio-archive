import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import {
  Dial,
  FrequencyDial,
  FrequencyRule,
  TalkWaveArt,
  TapeArt,
} from "@/components/broadcast-graphics";
import { PlaylistSection } from "@/components/playlist-section";
import { stationSummary } from "@/components/station-directory";
import { StationMark } from "@/components/station-mark";
import { getArchive, getStation, type PlaylistView, type StationView } from "@/lib/catalog.server";
import { formatDate, formatList, sourceLinks } from "@/lib/format";
import { stationFrequency } from "@/lib/station-code";
import { NoteText } from "@/components/note-text";

export const dynamicParams = false;

interface StationPageProps {
  params: Promise<{ game: string; station: string }>;
}

export function generateStaticParams() {
  return getArchive().games.flatMap((game) =>
    game.stations.map((station) => ({ game: game.slug, station: station.slug })),
  );
}

export async function generateMetadata({ params }: StationPageProps): Promise<Metadata> {
  const { game, station } = await params;
  const view = getStation(game, station);
  if (!view) return {};
  return {
    title: `${view.station.name}, ${view.game.game.name}`,
    description: `${view.station.name} in ${view.game.game.name}: ${view.station.musicStyle}. ${stationSummary(view)}.`,
  };
}

function navWhen(playlist: PlaylistView, multiMode: boolean): string {
  const date = formatDate(playlist.release.release.date);
  if (!multiMode) return date;
  const modes = formatList(playlist.modeNames);
  return playlist.release.release.date ? `${date} in ${modes}` : `${date}, ${modes}`;
}

interface NavGroup {
  key: string;
  first: PlaylistView;
  playlists: PlaylistView[];
}

/** Groups adjacent playlists that share a release and modes, so the jump list shows that line once. */
function navGroups(playlists: PlaylistView[]): NavGroup[] {
  const groups: NavGroup[] = [];
  for (const playlist of playlists) {
    const key = `${playlist.release.release.id}|${playlist.playlist.modeIds.join(",")}`;
    const last = groups.at(-1);
    if (last && last.key === key) last.playlists.push(playlist);
    else groups.push({ key, first: playlist, playlists: [playlist] });
  }
  return groups;
}

/** Years of a station's dated playlists, ascending and without repeats. */
function playlistYears(playlists: PlaylistView[]): number[] {
  const years = playlists
    .map((playlist) => playlist.release.release.date?.slice(0, 4))
    .filter((year): year is string => year !== undefined)
    .map(Number);
  return [...new Set(years)].sort((a, b) => a - b);
}

/** "2008" or "2008–2013". */
function yearSpan(years: number[]): string | null {
  const first = years[0];
  const last = years.at(-1);
  if (first === undefined || last === undefined) return null;
  return first === last ? String(first) : `${first}–${last}`;
}

/**
 * The banner's right-hand side: a compact summary of the station's playlists, sized to its
 * content, or the talk-wave motif for talk stations without a tracklist. It repeats what the page
 * shows below, so it is hidden from assistive technology.
 */
function StationAccent({ playlists, kind }: { playlists: PlaylistView[]; kind: StationView["station"]["kind"] }) {
  if (playlists.length === 0) {
    if (kind === "talk" || kind === "custom") {
      return <div className="station-banner__art">{kind === "talk" ? <TalkWaveArt /> : <TapeArt />}</div>;
    }
    return null;
  }
  const trackCount = playlists.reduce((total, playlist) => total + playlist.tracks.length, 0);
  const years = yearSpan(playlistYears(playlists));
  return (
    <dl className="station-readout" aria-hidden="true">
      <div>
        <dt>{playlists.length === 1 ? "Playlist" : "Playlists"}</dt>
        <dd>{playlists.length}</dd>
      </div>
      <div>
        <dt>{trackCount === 1 ? "Track" : "Tracks"}</dt>
        <dd>{trackCount}</dd>
      </div>
      {years ? (
        <div>
          <dt>{years.includes("–") ? "Years" : "Year"}</dt>
          <dd>{years}</dd>
        </div>
      ) : null}
    </dl>
  );
}

const monthYear = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

/** "Sep ’13" from "2013-09-17". */
function shortDate(isoDate: string): string {
  return `${monthYear.format(new Date(`${isoDate}T00:00:00Z`))} ’${isoDate.slice(2, 4)}`;
}

/**
 * A release name without the game's name or a parenthesised platform list, capitalised:
 * "GTA V launch (PS3 / Xbox 360)" gives "Launch", "Heists (PS4 / Xbox One)" gives "Heists".
 * A leading month and year is dropped too, since the dial label already gives the date.
 */
function shortReleaseName(name: string, game: StationView["game"]): string {
  let text = name.replace(/\s*\([^)]*\)/g, "").trim();
  for (const prefix of [game.game.name, game.shortName]) {
    if (text.startsWith(`${prefix} `)) text = text.slice(prefix.length + 1);
  }
  // The label already starts with the date: "April 2018 music licensing update" gives "Music licensing update".
  text = text.replace(/^[A-Z][a-z]+ \d{4} /, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Fractional year of an ISO date: 2013-09-17 gives about 2013.71. */
function yearPosition(isoDate: string): number {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const end = Date.UTC(date.getUTCFullYear() + 1, 0, 1);
  return date.getUTCFullYear() + (date.getTime() - start) / (end - start);
}

/**
 * The dial along the bottom of the banner. A station whose name carries a frequency shows it on
 * the FM band. Otherwise, when its playlists come from two or more dated releases, the dial shows
 * those releases at their real dates on a scale of whole years (numerals centred on each year),
 * each labelled with its date and short release name. A station with a single release, or with
 * all its releases in one year, gets no dial: the summary beside the title already gives the year.
 */
function stationDial(view: StationView) {
  const frequency = stationFrequency(view.station.name);
  if (frequency !== null) return <FrequencyDial frequency={frequency} />;
  const releases = new Map<string, { date: string; name: string }>();
  for (const playlist of view.playlists) {
    const { date, name } = playlist.release.release;
    if (date && !releases.has(date)) releases.set(date, { date, name });
  }
  const dated = [...releases.values()].sort((a, b) => a.date.localeCompare(b.date));
  const first = dated[0];
  const last = dated.at(-1);
  if (!first || !last || dated.length < 2) return null;
  const firstYear = Number(first.date.slice(0, 4));
  const lastYear = Number(last.date.slice(0, 4));
  // Releases within one year would crowd a mostly empty one-year scale; the summary gives the year.
  if (firstYear === lastYear) return null;
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
  return (
    <Dial
      className="dial--years"
      min={firstYear}
      max={lastYear + 1}
      labels={years.map((year) => ({ value: year + 0.5, text: String(year) }))}
      steps={years.length * 12}
      major={12}
      marks={dated.map((release) => ({
        value: yearPosition(release.date),
        label: `${shortDate(release.date)} ${shortReleaseName(release.name, view.game)}`,
        short: shortDate(release.date),
        lit: true,
      }))}
    />
  );
}

const TRACK_LANDING = `(function () {
  function land() {
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (error) { return; }
    var row = document.getElementById(id);
    if (!row || !row.classList.contains("track")) return;
    var rows = Array.prototype.slice.call(row.parentElement.children);
    var index = rows.indexOf(row);
    var section = row.closest(".playlist");
    var top = row.getBoundingClientRect().top;
    var margin = 0;
    if (index < 6 && section) margin = top - section.getBoundingClientRect().top + 16;
    if (!margin || margin > innerHeight * 0.66) {
      margin = 0;
      for (var k = index - 1; k >= 0; k--) {
        var height = rows[k].getBoundingClientRect().height;
        if (margin + height > innerHeight * 0.25) break;
        margin += height;
      }
      if (!margin) margin = 16;
    }
    // Near the end of the page the scroll would stop short: add space after the content (below
    // everything on screen, so nothing moves) so the target can still reach the upper half.
    var rowTop = top + scrollY;
    var limit = document.documentElement.scrollHeight - innerHeight;
    if (rowTop - margin > limit) {
      var main = document.getElementById("main");
      var pad = parseFloat(getComputedStyle(main).paddingBottom) || 0;
      main.style.paddingBottom = pad + (rowTop - margin - limit) + "px";
    }
    row.style.scrollMarginTop = margin + "px";
    // Instant, so the arrival does not slide (the page otherwise scrolls smoothly).
    row.scrollIntoView({ behavior: "instant" });
  }
  // Measure again once fonts and the page have loaded, unless the reader has moved already.
  var moved = false;
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (type) {
    addEventListener(type, function () { moved = true; }, { once: true, passive: true });
  });
  function settle() { if (!moved) land(); }
  land();
  addEventListener("hashchange", land);
  addEventListener("load", settle);
  if (document.fonts) document.fonts.ready.then(settle);
})();`;

/**
 * From 1200px: the playlist list is sticky (see the stylesheet) and marks the playlist in view,
 * the one whose section crosses the upper third of the screen, keeping it in view inside the list.
 */
const STATION_NAV = `(function () {
  var nav = document.querySelector(".playlist-nav");
  var links = nav ? Array.prototype.slice.call(nav.querySelectorAll(".playlist-nav__groups a")) : [];
  var sections = links.map(function (link) { return document.getElementById(link.getAttribute("href").slice(1)); });
  var current = null;
  function mark() {
    var line = innerHeight / 3, found = null;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i] && sections[i].getBoundingClientRect().top <= line) found = links[i];
    }
    if (!found) found = links[0] || null;
    if (found === current) return;
    if (current) current.removeAttribute("aria-current");
    current = found;
    if (!current) return;
    current.setAttribute("aria-current", "location");
    var box = nav.getBoundingClientRect(), item = current.getBoundingClientRect();
    if (item.top < box.top || item.bottom > box.bottom) nav.scrollTop += item.top - box.top - box.height / 3;
  }
  var queued = false;
  addEventListener("scroll", function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; mark(); });
  }, { passive: true });
  addEventListener("resize", mark);
  mark();
})();`;

export default async function StationPage({ params }: StationPageProps) {
  const { game: gameSlug, station: stationSlug } = await params;
  const view = getStation(gameSlug, stationSlug);
  if (!view) notFound();

  const { station, game, playlists } = view;
  // Modes are worth repeating in the jump list only when this station's playlists differ in them;
  // otherwise the station facts above already say it.
  const multiMode = new Set(playlists.map((playlist) => playlist.playlist.modeIds.join(","))).size > 1;
  const sources = sourceLinks(station.sourceUrls);
  const caveat = playlists.length > 0 ? game.playbackCaveat : null;
  const sourceLabel = sources.length === 1 ? "Station source" : "Station sources";
  const sourceList = sources.map((source, index) => (
    <span key={source.href}>
      <span className="nowrap">
        <a href={source.href} rel="external noreferrer">
          {source.label}
        </a>
        {index < sources.length - 1 ? "," : null}
      </span>
      {index < sources.length - 1 ? " " : null}
    </span>
  ));
  const navNameCounts = new Map<string, number>();
  for (const playlist of playlists) navNameCounts.set(playlist.navName, (navNameCounts.get(playlist.navName) ?? 0) + 1);
  const firstPlaylist = playlists[0];
  const untracked = playlists.length === 0;
  const dial = stationDial(view);
  const stationModes = station.modeIds.join(",");
  // Note-free tracklists read at a comfortable measure; a station with any notes keeps one edge.
  const hasNotes = playlists.some((playlist) => playlist.tracks.some((track) => track.appearance.notes));

  return (
    <>
      <ArchiveHeader currentGame={game.slug} />
      <main id="main" tabIndex={-1} className="page-wrap">
        <div className={dial ? "page-banner page-banner--station page-banner--dial" : "page-banner page-banner--station"}>
          <div className="shell page-intro page-intro--station">
            <div className="station-banner__layout">
              <div className="station-banner__primary">
                <nav aria-label="Breadcrumb" className="breadcrumb">
                  <Link prefetch={false} href={game.href}>{game.game.name}</Link>
                </nav>
                <div className="station-hero">
                  <StationMark
                    name={station.name}
                    slug={view.slug}
                    kind={station.kind}
                    musicStyle={station.musicStyle}
                    size="lg"
                  />
                  <div className="station-hero__copy">
                    <h1 className="page-title">{station.name}</h1>
                    <p className="lede">{station.musicStyle}</p>
                  </div>
                </div>
              </div>
              <StationAccent playlists={playlists} kind={station.kind} />
            </div>
            <dl className="facts">
              {station.hostOrDj ? (
                <div>
                  <dt>Hosted by</dt>
                  <dd className="facts__multiline">{station.hostOrDj}</dd>
                </div>
              ) : null}
              <div>
                <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
                <dd>{formatList(view.modeNames)}</dd>
              </div>
              {untracked ? null : (
                <div className="facts__sources">
                  <dt>{sourceLabel}</dt>
                  <dd>{sourceList}</dd>
                </div>
              )}
            </dl>
            {station.notes && !untracked ? (
              <p className="station-notes">
                <NoteText text={station.notes} />
              </p>
            ) : null}
            {dial ? <div className="page-banner__dial">{dial}</div> : null}
          </div>
          {dial ? null : (
            <div className="page-banner__rule">
              <div className="shell">
                <FrequencyRule />
              </div>
            </div>
          )}
        </div>

        <div className="shell page">
          <div
            className={
              playlists.length === 0
                ? "split split--untracked"
                : [
                    "split split--station",
                    playlists.length > 1 ? "" : "split--no-nav",
                    hasNotes ? "" : "split--measure",
                  ]
                    .filter(Boolean)
                    .join(" ")
            }
          >
            {playlists.length > 1 ? (
              <nav aria-labelledby="playlists-heading" className="split__nav playlist-nav">
                <div className="playlist-nav__head">
                  <h2 id="playlists-heading" className="side-title">
                    Playlists
                  </h2>
                  {firstPlaylist ? (
                    <a href={`#${firstPlaylist.anchor}`} className="skip-to-tracks">
                      Skip to the first tracklist
                    </a>
                  ) : null}
                </div>
                {caveat ? <p className="caveat">{caveat}</p> : null}
                <ol className="playlist-nav__groups">
                  {navGroups(playlists).map((group) => (
                    <li key={group.key}>
                      <p className="playlist-nav__group">
                        <span className="playlist-nav__release">{group.first.release.release.name}</span>
                        <span className="playlist-nav__sep">, </span>
                        <span className="playlist-nav__when">{navWhen(group.first, multiMode)}</span>
                      </p>
                      <ul>
                        {group.playlists.map((playlist) => (
                          <li key={playlist.playlist.id}>
                            <a href={`#${playlist.anchor}`}>
                              {playlist.navName}
                              {(navNameCounts.get(playlist.navName) ?? 0) > 1 ? (
                                // The visible group heading says which release; screen readers get it in the name.
                                <span className="visually-hidden">, {playlist.release.release.name}</span>
                              ) : null}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}

            <div className="split__main">
              {playlists.length === 0 ? (
                <div className="empty-note empty-note--station">
                  <p className="empty-note__text">
                    {station.kind === "custom"
                      ? "This station plays music you add to the game."
                      : "No tracklist is documented for this station."}
                  </p>
                  <p className="empty-note__hint">
                    {station.kind === "custom"
                      ? "There is no fixed tracklist to show. "
                      : station.kind === "talk"
                        ? "It is talk radio with no songs to list. "
                        : ""}
                    Pick another {game.shortName} station from the list.
                  </p>
                </div>
              ) : (
                <>
                  {caveat && playlists.length === 1 ? <p className="caveat">{caveat}</p> : null}
                  {playlists.map((playlist) => (
                    <PlaylistSection
                      key={playlist.playlist.id}
                      view={playlist}
                      showModes={playlist.playlist.modeIds.join(",") !== stationModes}
                    />
                  ))}
                </>
              )}
              {untracked ? (
                // Without a tracklist, the note and sources sit under the notice at every width.
                <section aria-labelledby="about-heading" className="station-about">
                  <h2 id="about-heading" className="side-title">
                    About this station
                  </h2>
                  {station.notes ? (
                    <p className="station-about__notes">
                      <NoteText text={station.notes} />
                    </p>
                  ) : null}
                  <p className="sources">
                    <span className="sources__label">{sourceLabel}: </span>
                    {sourceList}
                  </p>
                </section>
              ) : (
                // On narrow screens the station sources follow the tracklists instead of preceding them.
                <p className="sources station-sources--narrow">
                  <span className="sources__label">{sourceLabel}: </span>
                  {sourceList}
                </p>
              )}
            </div>

            <nav aria-labelledby="game-stations-heading" className="split__stations station-nav">
              <h2 id="game-stations-heading" className="side-title">
                Stations in {game.shortName}
              </h2>
              <ul>
                {game.stations.map((other) => (
                  <li key={other.slug}>
                    <Link href={other.href} prefetch={false} aria-current={other.slug === view.slug ? "page" : undefined}>
                      <StationMark
                        name={other.station.name}
                        slug={other.slug}
                        kind={other.station.kind}
                        musicStyle={other.station.musicStyle}
                        size="sm"
                      />
                      <span className="station-nav__name">{other.station.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
        {/*
          Landing on a track (a link from search): when it is among the first six rows of its
          playlist and the heading fits in two thirds of the screen, the playlist heading shows
          above it; otherwise the top of the screen falls between two rows, with up to a quarter of
          a screen of earlier rows in view (or the last row edge reachable near the page end).
          Without JavaScript the stylesheet's scroll margin applies.
        */}
        <script dangerouslySetInnerHTML={{ __html: TRACK_LANDING }} />
        <script dangerouslySetInnerHTML={{ __html: STATION_NAV }} />
      </main>
    </>
  );
}
