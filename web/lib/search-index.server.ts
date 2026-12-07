import "server-only";

import { getArchive } from "./catalog.server";
import { normalize, type SearchIndex } from "./search";

let cached: SearchIndex | undefined;

/**
 * Builds the search index: each song once, with references to every playlist row it appears in.
 * Recordings whose title and artist differ only in case or punctuation (for example
 * "ScHoolboy Q" and "Schoolboy Q") are listed once under the first spelling met.
 */
export function buildSearchIndex(): SearchIndex {
  if (cached) return cached;
  const archive = getArchive();
  const index: SearchIndex = { version: 1, games: [], stations: [], playlists: [], recordings: [] };
  const recordingIndex = new Map<string, number>();

  archive.games.forEach((gameView, gamePosition) => {
    index.games.push({
      id: gameView.game.id,
      name: gameView.game.name,
      shortName: gameView.shortName,
      href: gameView.href,
      modes: gameView.game.modes.map(({ id, name }) => ({ id, name })),
    });

    for (const stationView of gameView.stations) {
      const stationPosition = index.stations.push([
        stationView.station.name,
        gamePosition,
        stationView.href,
        stationView.station.kind,
        stationView.station.musicStyle,
        stationView.slug,
        stationView.logo,
      ]) - 1;
      for (const playlistView of stationView.playlists) {
        const { playlist, release } = playlistView;
        const playlistPosition =
          index.playlists.push([
            stationPosition,
            playlist.label,
            playlistView.subtitle,
            release.release.date,
            [...playlist.modeIds],
            playlistView.slug,
          ]) - 1;

        for (const track of playlistView.tracks) {
          const ref: [number, number] = [playlistPosition, track.appearance.position];
          const key = `${normalize(track.recording.title)}\n${normalize(track.recording.artistCredit)}`;
          const existing = recordingIndex.get(key);
          const entry = existing === undefined ? undefined : index.recordings[existing];
          if (entry) {
            entry[2].push(ref);
          } else {
            recordingIndex.set(
              key,
              index.recordings.push([track.recording.title, track.recording.artistCredit, [ref]]) - 1,
            );
          }
        }
      }
    }
  });

  cached = index;
  return index;
}

/** Number of distinct songs with at least one appearance in the given game. */
export function songCountForGame(gameId: string): number {
  const index = buildSearchIndex();
  const gamePosition = index.games.findIndex((game) => game.id === gameId);
  return index.recordings.filter(([, , refs]) =>
    refs.some(([playlist]) => index.stations[index.playlists[playlist]?.[0] ?? -1]?.[1] === gamePosition),
  ).length;
}

/** Number of distinct songs with at least one appearance in the given game mode. */
export function songCountForMode(gameId: string, modeId: string): number {
  const index = buildSearchIndex();
  const gamePosition = index.games.findIndex((game) => game.id === gameId);
  return index.recordings.filter(([, , refs]) =>
    refs.some(([playlistPosition]) => {
      const playlist = index.playlists[playlistPosition];
      return playlist !== undefined && index.stations[playlist[0]]?.[1] === gamePosition && playlist[4].includes(modeId);
    }),
  ).length;
}

/** Number of distinct songs the search covers. */
export function searchableSongCount(): number {
  return buildSearchIndex().recordings.length;
}
