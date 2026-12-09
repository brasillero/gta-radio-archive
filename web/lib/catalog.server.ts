import "server-only";

import {
  CatalogSchema,
  type Appearance,
  type Catalog,
  type Game,
  type Playlist,
  type Recording,
  type Release,
  type Station,
} from "../../src/catalog";
import gtaIiiData from "../../data/gta-iii.json";
import gtaViceCityData from "../../data/gta-vice-city.json";
import gtaSanAndreasData from "../../data/gta-san-andreas.json";
import gtaIvData from "../../data/gta-iv.json";
import gtaVData from "../../data/catalog.json";
import gtaViData from "../../data/gta-vi.json";
import { gameShortName, gameTitleParts } from "./format";
import type { StationLogo } from "./station-logo";
import { stationLogo } from "./station-logos.server";
import {
  gameHref,
  playlistAnchor,
  playlistSlugFromId,
  releaseAnchor,
  releaseSlugFromId,
  stationHref,
  stationSlugFromId,
  trackAnchor,
} from "./routes";

// Launch order is derived from release dates below; this list only names the files.
const SOURCES: readonly { file: string; data: unknown }[] = [
  { file: "data/gta-iii.json", data: gtaIiiData },
  { file: "data/gta-vice-city.json", data: gtaViceCityData },
  { file: "data/gta-san-andreas.json", data: gtaSanAndreasData },
  { file: "data/gta-iv.json", data: gtaIvData },
  { file: "data/catalog.json", data: gtaVData },
  { file: "data/gta-vi.json", data: gtaViData },
];

// The GTA IV catalog records which lineup introduced a track; what plays depends on the installed edition.
// GTA VI lists Rockstar's credited lineups; some tracks and stations unlock as the story goes on.
const PLAYBACK_CAVEATS: Readonly<Record<string, string>> = {
  "gta-iv": "In-game playback depends on your platform and edition.",
  "gta-vi": "Some tracks and stations unlock during Story Mode.",
};

export interface ReleaseView {
  release: Release;
  slug: string;
  anchor: string;
  href: string;
  /** Playlists this release introduced, in station order. */
  playlists: PlaylistView[];
}

export interface TrackView {
  appearance: Appearance;
  recording: Recording;
  anchor: string;
}

export interface PlaylistView {
  playlist: Playlist;
  slug: string;
  anchor: string;
  href: string;
  station: StationView;
  release: ReleaseView;
  /** Name that tells this playlist apart within its station. */
  navName: string;
  /** Secondary line under the label, or null when it would repeat the label. */
  mixCredit: string | null;
  /**
   * Line under the label that tells this playlist apart from others on the station:
   * the mix credit, or the release name when the station repeats the label without a mix.
   */
  subtitle: string | null;
  modeNames: string[];
  tracks: TrackView[];
  sourceUrls: string[];
}

export interface StationView {
  station: Station;
  slug: string;
  href: string;
  /** The station's own logo, self-hosted, or null to show the generated mark. */
  logo: StationLogo | null;
  game: GameView;
  modeNames: string[];
  playlists: PlaylistView[];
  trackCount: number;
}

export interface GameView {
  game: Game;
  slug: string;
  href: string;
  shortName: string;
  title: { series: string; distinct: string };
  launchDate: string;
  launchYear: number;
  modeNames: Map<string, string>;
  stations: StationView[];
  /** Dated releases in ascending order, then undated ones. */
  releases: ReleaseView[];
  playlistCount: number;
  trackCount: number;
  /** Shown near playlist navigation where playback varies by edition. */
  playbackCaveat: string | null;
}

export interface Archive {
  games: GameView[];
  catalogs: Map<string, Catalog>;
  appearanceCount: number;
}

function parseCatalog(file: string, data: unknown): Catalog {
  const result = CatalogSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 20)
      .map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`${file} failed catalog validation:\n${issues}`);
  }
  return result.data;
}

/** Sorts by ISO date ascending with undated items last; Array#sort is stable, so ties keep catalog order. */
function byDateThenUndated<T>(items: readonly T[], date: (item: T) => string | null): T[] {
  return [...items].sort((a, b) => {
    const left = date(a);
    const right = date(b);
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left < right ? -1 : 1;
  });
}

function requireValue<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

function buildGame(catalog: Catalog, file: string): GameView {
  const game = requireValue(catalog.games[0], `${file} has no game`);
  if (catalog.games.length !== 1) throw new Error(`${file} must hold exactly one game`);

  const modeNames = new Map(game.modes.map((mode) => [mode.id, mode.name]));
  const namesFor = (ids: readonly string[]) =>
    ids.map((id) => requireValue(modeNames.get(id), `${file}: unknown mode ${id}`));

  const dated = catalog.releases.flatMap((release) => (release.date ? [release.date] : [])).sort();
  const launchDate = requireValue(dated[0], `${file} has no dated release`);

  const view: GameView = {
    game,
    slug: game.id,
    href: gameHref(game.id),
    shortName: gameShortName(game.name),
    title: gameTitleParts(game.name),
    launchDate,
    launchYear: Number(launchDate.slice(0, 4)),
    modeNames,
    stations: [],
    releases: [],
    playlistCount: catalog.playlists.length,
    trackCount: catalog.appearances.length,
    playbackCaveat: PLAYBACK_CAVEATS[game.id] ?? null,
  };

  const releaseById = new Map<string, ReleaseView>();
  for (const release of byDateThenUndated(catalog.releases, (r) => r.date)) {
    const slug = releaseSlugFromId(release.id, game.id);
    const anchor = releaseAnchor(slug);
    const releaseView: ReleaseView = { release, slug, anchor, href: `${view.href}#${anchor}`, playlists: [] };
    releaseById.set(release.id, releaseView);
    view.releases.push(releaseView);
  }

  const recordings = new Map(catalog.recordings.map((recording) => [recording.id, recording]));
  const appearancesByPlaylist = new Map<string, Appearance[]>();
  for (const appearance of catalog.appearances) {
    const list = appearancesByPlaylist.get(appearance.playlistId) ?? [];
    list.push(appearance);
    appearancesByPlaylist.set(appearance.playlistId, list);
  }

  const stationSlugs = new Set<string>();
  for (const station of catalog.stations) {
    const slug = stationSlugFromId(station.id, game.id);
    if (stationSlugs.has(slug)) throw new Error(`${file}: station slug collision on ${slug}`);
    stationSlugs.add(slug);

    const stationView: StationView = {
      station,
      slug,
      href: stationHref(view.slug, slug),
      logo: stationLogo(station),
      game: view,
      modeNames: namesFor(station.modeIds),
      playlists: [],
      trackCount: 0,
    };

    const playlists = catalog.playlists.filter((playlist) => playlist.stationId === station.id);
    const ordered = byDateThenUndated(playlists, (playlist) =>
      requireValue(releaseById.get(playlist.releaseId), `${file}: unknown release ${playlist.releaseId}`).release.date,
    );

    const labelCounts = new Map<string, number>();
    for (const playlist of playlists) labelCounts.set(playlist.label, (labelCounts.get(playlist.label) ?? 0) + 1);

    const playlistSlugs = new Set<string>();
    for (const playlist of ordered) {
      const playlistSlug = playlistSlugFromId(playlist.id, station.id);
      if (playlistSlugs.has(playlistSlug)) throw new Error(`${file}: playlist slug collision on ${playlistSlug}`);
      playlistSlugs.add(playlistSlug);

      const release = requireValue(releaseById.get(playlist.releaseId), `${file}: unknown release ${playlist.releaseId}`);
      const tracks = [...(appearancesByPlaylist.get(playlist.id) ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((appearance) => ({
          appearance,
          recording: requireValue(recordings.get(appearance.recordingId), `${file}: unknown recording ${appearance.recordingId}`),
          anchor: trackAnchor(playlistSlug, appearance.position),
        }));
      const anchor = playlistAnchor(playlistSlug);
      const mixCredit = playlist.mix && playlist.mix !== playlist.label ? playlist.mix : null;
      const repeatedLabel = (labelCounts.get(playlist.label) ?? 0) > 1;
      const subtitle = mixCredit ?? (repeatedLabel ? release.release.name : null);

      const playlistView: PlaylistView = {
        playlist,
        slug: playlistSlug,
        anchor,
        href: `${stationView.href}#${anchor}`,
        station: stationView,
        release,
        navName: playlist.mix ?? playlist.label,
        mixCredit,
        subtitle,
        modeNames: namesFor(playlist.modeIds),
        tracks,
        sourceUrls: [...new Set(tracks.map((track) => track.appearance.sourceUrl))],
      };
      stationView.playlists.push(playlistView);
      stationView.trackCount += tracks.length;
      release.playlists.push(playlistView);
    }

    view.stations.push(stationView);
  }

  return view;
}

let cached: Archive | undefined;

export function getArchive(): Archive {
  if (cached) return cached;

  const catalogs = new Map<string, Catalog>();
  const games: GameView[] = [];
  let appearanceCount = 0;

  for (const { file, data } of SOURCES) {
    const catalog = parseCatalog(file, data);
    const view = buildGame(catalog, file);
    if (catalogs.has(view.game.id)) throw new Error(`${file}: duplicate game ${view.game.id}`);
    catalogs.set(view.game.id, catalog);
    games.push(view);
    appearanceCount += catalog.appearances.length;
  }

  games.sort((a, b) => (a.launchDate < b.launchDate ? -1 : a.launchDate > b.launchDate ? 1 : 0));
  cached = { games, catalogs, appearanceCount };
  return cached;
}

export function getGame(slug: string): GameView | undefined {
  return getArchive().games.find((game) => game.slug === slug);
}

export function getStation(gameSlug: string, stationSlug: string): StationView | undefined {
  return getGame(gameSlug)?.stations.find((station) => station.slug === stationSlug);
}
