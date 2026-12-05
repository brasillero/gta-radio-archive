// URL and fragment helpers shared by the browse pages and the search client.
// Every in-app link is built here so browse and search always agree.

function stripPrefix(id: string, prefix: string, kind: string): string {
  if (!id.startsWith(prefix)) {
    throw new Error(`${kind} ID "${id}" does not start with "${prefix}"`);
  }
  const slug = id.slice(prefix.length);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`${kind} ID "${id}" does not end in a single URL-safe segment`);
  }
  return slug;
}

/** "gta-iv/the-beat-102-7" in game "gta-iv" becomes "the-beat-102-7". */
export function stationSlugFromId(stationId: string, gameId: string): string {
  return stripPrefix(stationId, `${gameId}/`, "Station");
}

/** "gta-iv/releases/original-console" becomes "original-console". */
export function releaseSlugFromId(releaseId: string, gameId: string): string {
  return stripPrefix(releaseId, `${gameId}/releases/`, "Release");
}

/** "gta-iv/the-beat-102-7/playlists/original-console-dj-mister-cee" becomes "original-console-dj-mister-cee". */
export function playlistSlugFromId(playlistId: string, stationId: string): string {
  return stripPrefix(playlistId, `${stationId}/playlists/`, "Playlist");
}

export function homeHref(): string {
  return "/";
}

export function gameHref(gameSlug: string): string {
  return `/games/${gameSlug}/`;
}

export function stationHref(gameSlug: string, stationSlug: string): string {
  return `/games/${gameSlug}/stations/${stationSlug}/`;
}

export function releaseAnchor(releaseSlug: string): string {
  return `release-${releaseSlug}`;
}

export function playlistAnchor(playlistSlug: string): string {
  return `playlist-${playlistSlug}`;
}

export function trackAnchor(playlistSlug: string, position: number): string {
  return `track-${playlistSlug}-${position}`;
}

export function searchHref(params: { q?: string; game?: string; mode?: string } = {}): string {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.game) query.set("game", params.game);
  if (params.mode) query.set("mode", params.mode);
  const text = query.toString();
  return text ? `/search/?${text}` : "/search/";
}

export const SEARCH_INDEX_PATH = "/search-index.json";
