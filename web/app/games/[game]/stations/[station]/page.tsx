import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import {
  BroadcastNoticeGraphic,
  Dial,
  FrequencyDial,
  FrequencyRule,
  TalkWaveArt,
  yearLabels,
} from "@/components/broadcast-graphics";
import { PlaylistSection } from "@/components/playlist-section";
import { stationSummary } from "@/components/station-directory";
import { StationMark } from "@/components/station-mark";
import { getArchive, getStation, type PlaylistView, type StationView } from "@/lib/catalog.server";
import { formatDate, formatList, sourceLinks } from "@/lib/format";
import { stationFrequency } from "@/lib/station-code";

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
    return kind === "talk" ? (
      <div className="station-banner__art">
        <TalkWaveArt />
      </div>
    ) : null;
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

/**
 * The dial along the bottom of the banner: the station's frequency on the FM band when its name
 * has one, otherwise the game's release years with this station's playlist years lit.
 */
function stationDial(view: StationView) {
  const frequency = stationFrequency(view.station.name);
  if (frequency !== null) return <FrequencyDial frequency={frequency} />;
  const lit = playlistYears(view.playlists);
  if (lit.length === 0) return null;
  const releaseYears = view.game.releases
    .map((release) => release.release.date?.slice(0, 4))
    .filter((year): year is string => year !== undefined)
    .map(Number);
  const first = Math.min(view.game.launchYear, ...releaseYears, ...lit);
  const last = Math.max(first + 1, ...releaseYears, ...lit);
  const marks = [...new Set([...releaseYears, ...lit])].map((value) => ({ value, lit: lit.includes(value) }));
  return (
    <Dial
      className="dial--years"
      min={first}
      max={last}
      labels={yearLabels(first, last, lit)}
      steps={(last - first) * 4}
      major={4}
      marks={marks}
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
      <a href={source.href} rel="external noreferrer">
        {source.label}
      </a>
      {index < sources.length - 1 ? ", " : null}
    </span>
  ));
  const navNameCounts = new Map<string, number>();
  for (const playlist of playlists) navNameCounts.set(playlist.navName, (navNameCounts.get(playlist.navName) ?? 0) + 1);
  const firstPlaylist = playlists[0];
  const dial = stationDial(view);
  const stationModes = station.modeIds.join(",");
  // Note-free tracklists read at a comfortable measure; a station with any notes keeps one edge.
  const hasNotes = playlists.some((playlist) => playlist.tracks.some((track) => track.appearance.notes));

  return (
    <>
      <ArchiveHeader currentGame={game.slug} />
      <main id="main" tabIndex={-1} className="page-wrap">
        <div className="page-banner page-banner--station">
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
              <div className="facts__sources">
                <dt>{sourceLabel}</dt>
                <dd>{sourceList}</dd>
              </div>
            </dl>
            {station.notes ? <p className="station-notes">{station.notes}</p> : null}
            {dial ? <div className="page-banner__dial">{dial}</div> : null}
          </div>
          <div className={dial ? "page-banner__rule page-banner__rule--narrow" : "page-banner__rule"}>
            <div className="shell">
              <FrequencyRule />
            </div>
          </div>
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
                  <BroadcastNoticeGraphic kind={station.kind} />
                  <div className="empty-note__body">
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
              {/* On narrow screens the station sources follow the tracklists instead of preceding them. */}
              <p className="sources station-sources--narrow">
                <span className="sources__label">{sourceLabel}: </span>
                {sourceList}
              </p>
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
      </main>
    </>
  );
}
