import type { Station } from "../../src/catalog";
import { isStationLogo, type StationLogo } from "./station-logo";
import { trackAnchor } from "./routes";

/** Shape of /search-index.json. Arrays reference each other by position to keep the file small. */
export interface SearchIndex {
  version: 1;
  games: { id: string; name: string; shortName: string; href: string; modes: { id: string; name: string }[] }[];
  /** [name, game index, page href, kind, music style, slug, logo or null] */
  stations: [string, number, string, Station["kind"], string, string, StationLogo | null][];
  /** [station index, label, subtitle (mix credit, or release name for a repeated label) or null, ISO date or null, mode IDs, playlist slug] */
  playlists: [number, string, string | null, string | null, string[], string][];
  /** [title, artist credit, [playlist index, position][]] */
  recordings: [string, string, [number, number][]][];
}

export interface SearchFilters {
  q: string;
  game: string;
  mode: string;
}

export interface AppearanceHit {
  key: string;
  href: string;
  stationName: string;
  stationKind: Station["kind"];
  stationSlug: string;
  stationLogo: StationLogo | null;
  musicStyle: string;
  gameId: string;
  gameName: string;
  gameShortName: string;
  playlistLabel: string;
  /** Mix credit, or the release name when the station repeats the label. */
  subtitle: string | null;
  date: string | null;
  /** Empty for games with a single mode, where the mode adds nothing. */
  modeNames: string[];
  position: number;
}

export interface SearchResult {
  key: string;
  title: string;
  artist: string;
  appearances: AppearanceHit[];
}

/**
 * Lowercases, strips accents and folds punctuation so "Beyoncé" matches "beyonce"
 * and the initialisms "N.W.A." and "R.E.M." match "nwa" and "rem".
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’`]/g, "")
    .replace(/(?<![\p{L}\p{N}])(?:\p{L}\.){2,}\p{L}?(?![\p{L}\p{N}])/gu, (initialism) => initialism.replace(/\./g, ""))
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

interface PreparedRecording {
  index: number;
  title: string;
  words: string;
}

export interface PreparedIndex {
  index: SearchIndex;
  recordings: PreparedRecording[];
}

export function isSearchIndex(value: unknown): value is SearchIndex {
  return (
    typeof value === "object" &&
    value !== null &&
    "version" in value &&
    value.version === 1 &&
    "games" in value &&
    Array.isArray(value.games) &&
    "stations" in value &&
    Array.isArray(value.stations) &&
    "playlists" in value &&
    Array.isArray(value.playlists) &&
    "recordings" in value &&
    Array.isArray(value.recordings)
  );
}

export function prepareIndex(index: SearchIndex): PreparedIndex {
  return {
    index,
    recordings: index.recordings.map(([title, artist], position) => {
      const normalizedTitle = normalize(title);
      return { index: position, title: normalizedTitle, words: ` ${normalizedTitle} ${normalize(artist)} ` };
    }),
  };
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function search(prepared: PreparedIndex, filters: SearchFilters): SearchResult[] {
  const query = normalize(filters.q);
  if (!query) return [];
  const tokens = query.split(" ");
  const { index } = prepared;
  const gameIndex = filters.game ? index.games.findIndex((game) => game.id === filters.game) : -1;
  if (filters.game && gameIndex < 0) return [];

  const ranked: { rank: number; result: SearchResult }[] = [];

  for (const recording of prepared.recordings) {
    let rank: number;
    if (recording.title === query) rank = 0;
    else if (recording.title.startsWith(query)) rank = 1;
    else if (tokens.every((token) => recording.words.includes(` ${token}`))) rank = 2;
    else continue;

    const entry = index.recordings[recording.index];
    if (!entry) continue;
    const [title, artist, refs] = entry;

    const appearances: AppearanceHit[] = [];
    for (const [playlistIndex, position] of refs) {
      const playlist = index.playlists[playlistIndex];
      if (!playlist) continue;
      const [stationIndex, label, subtitle, date, modeIds, slug] = playlist;
      const station = index.stations[stationIndex];
      if (!station) continue;
      const [stationName, stationGame, stationHref, stationKind, musicStyle, stationSlug, logo] = station;
      const game = index.games[stationGame];
      if (!game) continue;
      if (gameIndex >= 0 && stationGame !== gameIndex) continue;
      if (gameIndex >= 0 && filters.mode && !modeIds.includes(filters.mode)) continue;

      appearances.push({
        key: `${playlistIndex}-${position}`,
        href: `${stationHref}#${trackAnchor(slug, position)}`,
        stationName,
        stationKind,
        stationSlug,
        // The index is fetched at runtime; a malformed logo falls back to the generated mark.
        stationLogo: isStationLogo(logo) ? logo : null,
        musicStyle,
        gameId: game.id,
        gameName: game.name,
        gameShortName: game.shortName,
        playlistLabel: label,
        subtitle,
        date,
        modeNames:
          game.modes.length > 1 ? modeIds.map((id) => game.modes.find((mode) => mode.id === id)?.name ?? id) : [],
        position,
      });
    }
    if (appearances.length === 0) continue;

    ranked.push({ rank, result: { key: String(recording.index), title, artist, appearances } });
  }

  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      collator.compare(a.result.title, b.result.title) ||
      collator.compare(a.result.artist, b.result.artist),
  );
  return ranked.map(({ result }) => result);
}
