import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StructuredData } from "@/components/structured-data";
import { gameLabel, pageMetadata } from "@/lib/seo";
import { ArchiveHeader } from "@/components/archive-header";
import { Dial } from "@/components/broadcast-graphics";
import { RadioReceiver } from "@/components/radio-receiver";
import { PlaylistSection } from "@/components/playlist-section";
import { StationPageEffects } from "@/components/station-page-effects";
import { StationLogo } from "@/components/station-logo";
import { getArchive, getStation, type PlaylistView, type StationView } from "@/lib/catalog.server";
import { formatDate, formatList, keepPlatformsTogether, plural, sourceLinks } from "@/lib/format";
import { NoteText } from "@/components/note-text";
import { WorldScene } from "@/components/world-scenes";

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
  const { name, musicStyle, kind } = view.station;
  const detail = view.trackCount
    ? `Browse ${plural(view.trackCount, "track")} from ${plural(view.playlists.length, "playlist")}.`
    : kind === "custom" ? "Play your own music in the game." : "Explore the station’s format and game modes.";
  return pageMetadata(
    view.href,
    `${name}${view.trackCount ? " Tracklist" : ""} – ${gameLabel(view.game)}`,
    `${name} in ${view.game.game.name}: ${musicStyle}. ${detail}`,
  );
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
 * When a station spans multiple years, mark the dates of its releases on a separate timeline.
 */
function stationDial(view: StationView) {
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
  const years = yearSpan(playlistYears(playlists));
  const dial = stationDial(view);
  const stationModes = station.modeIds.join(",");
  // Note-free tracklists read at a comfortable measure; a station with any notes keeps one edge.
  const hasNotes = playlists.some((playlist) => playlist.tracks.some((track) => track.appearance.notes));

  return (
    <>
      <StructuredData trail={[{ name: game.game.name, href: game.href }, { name: station.name, href: view.href }]} />
      <ArchiveHeader currentGame={game.slug} />
      <main id="main" tabIndex={-1} className="page-wrap world-page world-page--station" data-game={game.slug}>
        <header className="world-banner world-banner--station">
          <WorldScene world={game.slug} variant="station" eager />
          <div className="shell page-intro page-intro--station receiver-layout">
            <div>
              <nav aria-label="Breadcrumb" className="breadcrumb">
                <Link href={game.href}>{game.game.name}</Link>
              </nav>
              <div className="station-hero">
                <StationLogo
                  logo={view.logo}
                  name={station.name}
                  slug={view.slug}
                  kind={station.kind}
                  musicStyle={station.musicStyle}
                  size="lg"
                  eager
                />
                <div className="station-hero__copy">
                  <h1 className="page-title">{station.name}</h1>
                  <p className="lede">{station.musicStyle}</p>
                </div>
              </div>
              <dl className="station-credits">
                {playlists.length ? (
                  <div>
                    <dt>Tracklists</dt>
                    <dd>{playlists.length} / {plural(view.trackCount, "track")}{years ? ` / ${years}` : ""}</dd>
                  </div>
                ) : null}
                {station.hostOrDj ? (
                  <div>
                    <dt>Hosted by</dt>
                    <dd>{station.hostOrDj}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
                  <dd>{formatList(view.modeNames)}</dd>
                </div>
                {untracked ? null : (
                  <div className="station-credits__sources">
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
            </div>
            <div className="station-console">
              <RadioReceiver games={[game]} current={view} />
              {dial ? <div className="station-console__timeline">{dial}</div> : null}
            </div>
          </div>
        </header>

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
                    Editions
                  </h2>
                  {firstPlaylist ? (
                    <a href={`#${firstPlaylist.anchor}`} className="skip-to-tracks">
                      Go to the first setlist
                    </a>
                  ) : null}
                </div>
                {caveat ? <p className="caveat">{caveat}</p> : null}
                <ol className="playlist-nav__groups">
                  {navGroups(playlists).map((group) => (
                    <li key={group.key}>
                      <p className="playlist-nav__group">
                        <span className="playlist-nav__release">{keepPlatformsTogether(group.first.release.release.name)}</span>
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
                <p className="playlist-nav__stations">
                  <a href="#game-stations-heading">Stations in {game.shortName}</a>
                </p>
              </nav>
            ) : null}

            <div className="split__main">
              {playlists.length ? (
                <h2 className="section-title setlist-title">
                  <StationLogo
                    logo={view.logo}
                    name={station.name}
                    slug={view.slug}
                    kind={station.kind}
                    musicStyle={station.musicStyle}
                    size="sm"
                    alt={station.name}
                  />
                  Tracklist
                </h2>
              ) : null}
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
                    <Link href={other.href} aria-current={other.slug === view.slug ? "page" : undefined}>
                      <StationLogo
                        logo={other.logo}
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
        <StationPageEffects />
      </main>
    </>
  );
}
