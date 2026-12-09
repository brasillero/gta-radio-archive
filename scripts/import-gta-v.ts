import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { read, utils } from "xlsx";
import type { CellObject, WorkBook } from "xlsx";
import { CatalogSchema } from "../src/catalog.ts";
import type { Appearance, Catalog, Game, Playlist, Recording, Release, Station, YouTubeMedia } from "../src/catalog.ts";

const game: Game = {
  id: "gta-v",
  name: "Grand Theft Auto V",
  modes: [
    { id: "story-mode", name: "Story Mode" },
    { id: "online", name: "GTA Online" },
  ],
};

const stationKinds = new Map<string, Station["kind"]>([
  ["Blaine County Radio", "talk"],
  ["West Coast Talk Radio (WCTR)", "talk"],
  ["Self Radio", "custom"],
  ["Media Player", "media-player"],
]);

type WorkbookRow = {
  get: (header: string) => CellObject | undefined;
  label: string;
};

function readRows(book: WorkBook, sheetName: string, headerRow: number): WorkbookRow[] {
  const sheet = book.Sheets[sheetName];
  const range = sheet?.["!ref"];
  assert(range, "Missing or empty worksheet: " + sheetName);
  const { s: first, e: last } = utils.decode_range(range);
  const getCell = (r: number, c: number): CellObject | undefined => sheet[utils.encode_cell({ r, c })];
  const headers = new Map<string, number>();
  for (let col = first.c; col <= last.c; col++) {
    const name = getCell(headerRow - 1, col)?.v;
    if (typeof name !== "string" || !name) continue;
    assert(!headers.has(name), "Duplicate column in " + sheetName + ": " + name);
    headers.set(name, col);
  }

  const rows: WorkbookRow[] = [];
  const columns = [...headers.values()];
  for (let r = headerRow; r <= last.r; r++) {
    if (!columns.some((col) => getCell(r, col)?.v != null)) continue;
    rows.push({
      label: sheetName + " row " + (r + 1),
      get(header) {
        const column = headers.get(header);
        assert(column !== undefined, "Missing column in " + sheetName + ": " + header);
        return getCell(r, column);
      },
    });
  }
  return rows;
}

function requiredText(row: WorkbookRow, header: string): string {
  const value = optionalText(row, header);
  assert(value !== null && value.trim(), row.label + " is missing " + header);
  return value;
}

function optionalText(row: WorkbookRow, header: string): string | null {
  const value = row.get(header)?.v;
  if (value == null || value === "") return null;
  assert(typeof value === "string", row.label + " must contain text in " + header);
  return value;
}

function readLink(row: WorkbookRow, header: string): string | null {
  const link = row.get(header)?.l?.Target ?? optionalText(row, header);
  if (link === null) return null;
  assert(/^https?:\/\//.test(link), row.label + " is missing the URL for " + header);
  return link;
}

function requiredLink(row: WorkbookRow, header: string): string {
  const link = readLink(row, header);
  assert(link, row.label + " is missing " + header);
  return link;
}

function spotifyTrackId(url: string | null, rowLabel: string): string | null {
  if (url === null) return null;
  const match = /^https:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})(?:[?#].*)?$/.exec(url);
  assert(match, rowLabel + " has an invalid Spotify track URL: " + url);
  return match[1];
}

function readDate(row: WorkbookRow, header: string): string | null {
  const value = row.get(header)?.v;
  if (value == null) return null;
  assert(value instanceof Date, row.label + " must use an Excel date in " + header);
  return value.toISOString().slice(0, 10);
}

function slug(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function keyOf(...values: (string | null)[]): string {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex").slice(0, 16);
}

function stationModes(row: WorkbookRow): Station["modeIds"] {
  const availability = requiredText(row, "Availability");
  if (availability === "GTA Online") return ["online"];
  assert.equal(availability, "GTA V and GTA Online", row.label + " has an unknown availability");
  return ["story-mode", "online"];
}

function playlistModes(station: Station, release: Release): Playlist["modeIds"] {
  const onlineAdditions = ["The Cayo Perico Heist", "The Contract", "I-Wagen Week"];
  return onlineAdditions.includes(release.name) ? ["online"] : station.modeIds;
}

function findRelease(
  releases: Release[],
  station: string,
  name: string,
  date: string | null,
  rowLabel: string,
): Release {
  const matches = releases.filter((release) => release.name === name && release.date === date);
  if (matches.length === 1) return matches[0];
  const scoped = matches.filter((release) => release.scope.split(", ").includes(station));
  assert.equal(scoped.length, 1, rowLabel + " has no unique release for " + name);
  return scoped[0];
}

async function importWorkbook(path: string): Promise<Catalog> {
  const book = read(await readFile(path), { cellDates: true, UTC: true });

  const stationRows = readRows(book, "Stations", 7);
  const releaseRows = readRows(book, "Release dates", 5);
  const trackRows = readRows(book, "Tracks", 1);

  const stations = stationRows.map((row): Station => {
    const name = requiredText(row, "Station");
    const hostSource = row.get("Host or DJ")?.l?.Target;
    return {
      id: game.id + "/" + slug(name),
      gameId: game.id,
      name,
      kind: stationKinds.get(name) ?? "music",
      modeIds: stationModes(row),
      musicStyle: requiredText(row, "Music style"),
      hostOrDj: requiredText(row, "Host or DJ"),
      logoUrl: readLink(row, "Logo URL"),
      sourceUrls: [requiredLink(row, "Station source"), ...(hostSource ? [hostSource] : [])],
      notes: optionalText(row, "Details"),
    };
  });

  const releases = releaseRows.map((row): Release => {
    const name = requiredText(row, "First appearance");
    const date = readDate(row, "Release date");
    const scope = requiredText(row, "Station or mix");
    const additionalSource = readLink(row, "Additional source");
    return {
      id: game.id + "/releases/" + (date ?? "undated") + "-" + slug(name) + "-" + keyOf(scope).slice(0, 8),
      gameId: game.id,
      name,
      date,
      scope,
      notes: requiredText(row, "Release details"),
      sourceUrls: [requiredLink(row, "Release source"), ...(additionalSource ? [additionalSource] : [])],
    };
  });

  const stationsByName = new Map(stations.map((station) => [station.name, station]));
  assert.equal(stationsByName.size, stations.length, "Station names must be unique within the workbook");

  const playlists = new Map<string, Playlist>();
  const recordings = new Map<string, Recording>();
  const positions = new Map<string, number>();
  const stationTrackCounts = new Map<string, number>();
  const stationSpotifyCounts = new Map<string, number>();
  const releaseTrackCounts = new Map<string, number>();
  const appearances = trackRows.map((row) => {
    const stationName = requiredText(row, "Station");
    const station = stationsByName.get(stationName);
    assert(station, row.label + " references unknown station: " + stationName);
    const release = findRelease(
      releases, stationName, requiredText(row, "First appearance"), readDate(row, "First appearance date"), row.label,
    );
    const label = requiredText(row, "Edition or set");
    const mix = optionalText(row, "DJ set or playlist");
    const playlistId = station.id + "/playlists/" + slug(mix ?? label) + "-" + keyOf(release.id, label, mix).slice(0, 8);
    if (!playlists.has(playlistId)) {
      playlists.set(playlistId, {
        id: playlistId,
        stationId: station.id,
        releaseId: release.id,
        label,
        mix,
        modeIds: playlistModes(station, release),
      });
    }

    const title = requiredText(row, "Song title");
    const artistCredit = requiredText(row, "Artist");
    const recordingId = "recordings/" + keyOf(title, artistCredit);
    const existingRecording = recordings.get(recordingId);
    if (existingRecording) {
      assert.equal(existingRecording.title, title, "Recording ID collision");
      assert.equal(existingRecording.artistCredit, artistCredit, "Recording ID collision");
    } else {
      recordings.set(recordingId, { id: recordingId, title, artistCredit });
    }

    const position = (positions.get(playlistId) ?? 0) + 1;
    positions.set(playlistId, position);
    const spotifyId = spotifyTrackId(readLink(row, "Spotify"), row.label);
    stationTrackCounts.set(stationName, (stationTrackCounts.get(stationName) ?? 0) + 1);
    stationSpotifyCounts.set(stationName, (stationSpotifyCounts.get(stationName) ?? 0) + Number(spotifyId !== null));
    releaseTrackCounts.set(release.id, (releaseTrackCounts.get(release.id) ?? 0) + 1);
    return {
      playlistId,
      recordingId,
      position,
      media: spotifyId ? { spotify: { id: spotifyId } } : {},
      notes: optionalText(row, "Notes"),
      sourceUrl: requiredLink(row, "Source"),
    };
  });

  stationRows.forEach((row) => {
    const name = requiredText(row, "Station");
    assert.equal(stationTrackCounts.get(name) ?? 0, row.get("Track entries")?.v, row.label + " track count differs");
    assert.equal(stationSpotifyCounts.get(name) ?? 0, row.get("Spotify links")?.v, row.label + " Spotify count differs");
  });
  releaseRows.forEach((row, index) => {
    assert.equal(releaseTrackCounts.get(releases[index].id) ?? 0, row.get("Track entries")?.v, row.label + " track count differs");
  });

  return CatalogSchema.parse({
    schemaVersion: 2,
    games: [game],
    stations,
    releases,
    playlists: [...playlists.values()],
    recordings: [...recordings.values()],
    appearances,
  });
}

function replaceRows<T>(
  rows: T[],
  replacements: T[],
  belongsToGame: (row: T) => boolean,
  key: (row: T) => string,
): T[] {
  const remaining = new Map(replacements.map((row) => [key(row), row]));
  const merged: T[] = [];
  for (const row of rows) {
    if (!belongsToGame(row)) {
      merged.push(row);
      continue;
    }
    const id = key(row);
    const replacement = remaining.get(id);
    if (replacement) {
      merged.push(replacement);
      remaining.delete(id);
    }
  }
  return [...merged, ...remaining.values()];
}

function sameYouTubeMedia(a: YouTubeMedia | undefined, b: YouTubeMedia | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.id === b.id && a.kind === b.kind && a.start === b.start && a.end === b.end;
}

function samePlaylistTracklist(
  existingRows: readonly Appearance[],
  importedRows: readonly Appearance[],
): boolean {
  if (existingRows.length !== importedRows.length) return false;
  const existingByPosition = new Map(existingRows.map((row) => [row.position, row.recordingId]));
  return importedRows.every((row) => existingByPosition.get(row.position) === row.recordingId);
}

function preserveYouTubeMedia(
  existingAppearances: readonly Appearance[],
  importedAppearances: readonly Appearance[],
): Appearance[] {
  const scopeKey = (entry: Appearance) => `${entry.playlistId}\0${entry.recordingId}`;
  const existingByScope = new Map<string, Appearance[]>();
  const existingByPlaylist = new Map<string, Appearance[]>();
  for (const entry of existingAppearances) {
    const scope = scopeKey(entry);
    const scopeRows = existingByScope.get(scope);
    if (scopeRows) scopeRows.push(entry);
    else existingByScope.set(scope, [entry]);

    const playlistRows = existingByPlaylist.get(entry.playlistId);
    if (playlistRows) playlistRows.push(entry);
    else existingByPlaylist.set(entry.playlistId, [entry]);
  }

  const importedByScope = new Map<string, Appearance[]>();
  const importedByPlaylist = new Map<string, Appearance[]>();
  for (const entry of importedAppearances) {
    const scope = scopeKey(entry);
    const scopeRows = importedByScope.get(scope);
    if (scopeRows) scopeRows.push(entry);
    else importedByScope.set(scope, [entry]);

    const playlistRows = importedByPlaylist.get(entry.playlistId);
    if (playlistRows) playlistRows.push(entry);
    else importedByPlaylist.set(entry.playlistId, [entry]);
  }

  const unchangedPlaylists = new Map<string, Map<number, Appearance>>();
  for (const [playlistId, importedRows] of importedByPlaylist) {
    const existingRows = existingByPlaylist.get(playlistId);
    if (existingRows && samePlaylistTracklist(existingRows, importedRows)) {
      unchangedPlaylists.set(playlistId, new Map(existingRows.map((row) => [row.position, row])));
    }
  }

  return importedAppearances.map((entry) => {
    const scope = scopeKey(entry);
    const existingMatches = existingByScope.get(scope);
    if (!existingMatches || existingMatches.length === 0) return entry;

    const importedMatches = importedByScope.get(scope) ?? [];
    let youtube: YouTubeMedia | undefined;

    if (existingMatches.length === 1 && importedMatches.length === 1) {
      youtube = existingMatches[0].media.youtube;
    } else {
      const exactPositionMatch = unchangedPlaylists.get(entry.playlistId)?.get(entry.position);
      if (exactPositionMatch) {
        youtube = exactPositionMatch.media.youtube;
      } else if (
        existingMatches.length === importedMatches.length
        && existingMatches.every((row) => sameYouTubeMedia(row.media.youtube, existingMatches[0].media.youtube))
      ) {
        youtube = existingMatches[0].media.youtube;
      }
    }

    if (!youtube) return entry;
    return {
      ...entry,
      media: {
        ...entry.media,
        youtube: { ...youtube },
      },
    };
  });
}

function mergeGame(catalog: Catalog, imported: Catalog): Catalog {
  const belongsToGame = (row: { gameId: string }) => row.gameId === game.id;
  const byId = (row: { id: string }) => row.id;
  const stationIds = new Set(catalog.stations.filter(belongsToGame).map(byId));
  const usesGameStation = (playlist: Playlist) => stationIds.has(playlist.stationId);
  const playlistIds = new Set(catalog.playlists.filter(usesGameStation).map(byId));
  const usesGamePlaylist = (entry: Catalog["appearances"][number]) => playlistIds.has(entry.playlistId);
  const appearanceKey = (entry: Catalog["appearances"][number]) => entry.playlistId + ":" + entry.position;
  const existingGameAppearances = catalog.appearances.filter(usesGamePlaylist);
  const mergedImportedAppearances = preserveYouTubeMedia(existingGameAppearances, imported.appearances);
  const removedRecordingIds = new Set(existingGameAppearances.map(({ recordingId }) => recordingId));
  const retainedRecordingIds = new Set(catalog.appearances.filter((entry) => !usesGamePlaylist(entry)).map(({ recordingId }) => recordingId));
  const importedRecordingIds = new Set(imported.recordings.map(byId));
  const recordings = new Map(
    catalog.recordings
      .filter(({ id }) => !removedRecordingIds.has(id) || retainedRecordingIds.has(id) || importedRecordingIds.has(id))
      .map((recording) => [recording.id, recording]),
  );
  for (const recording of imported.recordings) {
    const existing = recordings.get(recording.id);
    if (existing) assert.deepEqual(existing, recording, "Conflicting recording: " + recording.id);
    else recordings.set(recording.id, recording);
  }

  return CatalogSchema.parse({
    schemaVersion: 2,
    games: replaceRows(catalog.games, imported.games, ({ id }) => id === game.id, byId),
    stations: replaceRows(catalog.stations, imported.stations, belongsToGame, byId),
    releases: replaceRows(catalog.releases, imported.releases, belongsToGame, byId),
    playlists: replaceRows(catalog.playlists, imported.playlists, usesGameStation, byId),
    recordings: [...recordings.values()],
    appearances: replaceRows(catalog.appearances, mergedImportedAppearances, usesGamePlaylist, appearanceKey),
  });
}

const args = process.argv.slice(2);
const verify = args[0] === "--check";
if (verify) args.shift();
assert(args.length <= 1 && !args[0]?.startsWith("--"), "Usage: node scripts/import-gta-v.ts [--check] [workbook.xlsx]");
const catalogPath = fileURLToPath(new URL("../data/catalog.json", import.meta.url));
const workbookPath = args[0] ?? fileURLToPath(new URL("../sources/gta-v.xlsx", import.meta.url));
const imported = await importWorkbook(workbookPath);
const currentText = await readFile(catalogPath, "utf8").catch((error: NodeJS.ErrnoException) => {
  if (error.code === "ENOENT") return null;
  throw error;
});
const result = currentText ? mergeGame(CatalogSchema.parse(JSON.parse(currentText)), imported) : imported;
if (verify) {
  assert(currentText, "The catalog has not been imported yet");
  assert.deepEqual(JSON.parse(currentText), result, "Catalog differs from the workbook import");
  console.log("GTA V catalog matches the workbook.");
} else {
  const stage = await mkdtemp(join(dirname(catalogPath), ".import-"));
  try {
    const stagedPath = join(stage, basename(catalogPath));
    await writeFile(stagedPath, JSON.stringify(result, null, 2) + "\n");
    await rename(stagedPath, catalogPath);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  console.log("Imported " + imported.appearances.length + " GTA V track appearances.");
}
