import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AppearanceMediaSchema, CatalogSchema, YouTubeMediaSchema, catalogWarnings } from "./catalog.ts";

const catalog = CatalogSchema.parse(JSON.parse(await readFile(new URL("../data/catalog.json", import.meta.url), "utf8")));
const gtaVi = CatalogSchema.parse(JSON.parse(await readFile(new URL("../data/gta-vi.json", import.meta.url), "utf8")));

test("one recording can have separate station debuts", () => {
  const recordings = catalog.recordings.filter(({ title, artistCredit }) => title === "Gospel" && artistCredit === "Dr. Dre feat. Eminem");
  assert.equal(recordings.length, 1);
  const appearances = catalog.appearances.filter(({ recordingId, playlistId }) =>
    recordingId === recordings[0].id && playlistId.startsWith("gta-v/"),
  );
  const stationDates = appearances.map(({ playlistId }) => {
    const playlist = catalog.playlists.find(({ id }) => id === playlistId);
    assert(playlist);
    const release = catalog.releases.find(({ id }) => id === playlist.releaseId);
    return [playlist.stationId, release?.date];
  });
  assert(stationDates.some(([station, date]) => station === "gta-v/radio-los-santos" && date === "2022-01-20"));
  assert(stationDates.some(([station, date]) => station === "gta-v/media-player" && date === "2021-12-15"));
});

test("separate mixes remain separate recordings", () => {
  const titles = catalog.recordings.filter(({ artistCredit }) => artistCredit === "Morcheeba").map(({ title }) => title);
  assert(titles.includes("Tape Loop"));
  assert(titles.includes("Tape Loop (Shortcheeba Mix)"));
});

test("invalid references and repeated positions produce validation issues", () => {
  const invalid = structuredClone(catalog);
  invalid.appearances[0].recordingId = "recordings/missing";
  invalid.appearances.push({ ...invalid.appearances[1] });
  invalid.playlists[0].releaseId = "gta-v/releases/missing";
  const validation = CatalogSchema.safeParse(invalid);
  assert(!validation.success);
  const paths = validation.error.issues.map(({ path }) => path.join("."));
  assert(paths.includes("appearances.0.recordingId"));
  assert(paths.includes("appearances." + catalog.appearances.length + ".position"));
  assert(paths.includes("playlists.0.releaseId"));
});

test("malformed dates and media IDs are rejected", () => {
  const invalid = structuredClone(catalog);
  invalid.releases[0].date = "2014-02-30";
  invalid.appearances[0].media = { spotify: { id: "invalid" } };
  const validation = CatalogSchema.safeParse(invalid);
  assert(!validation.success);
  const paths = validation.error.issues.map(({ path }) => path.join("."));
  assert(paths.includes("releases.0.date"));
  assert(paths.includes("appearances.0.media.spotify.id"));
});

test("media schemas reject bad IDs, invalid YouTube ranges, and unknown provider keys", () => {
  assert(!AppearanceMediaSchema.safeParse({ spotify: { id: "too-short" } }).success);
  assert(!AppearanceMediaSchema.safeParse({ youtube: { id: "bad", kind: "art-track" } }).success);
  assert(!AppearanceMediaSchema.safeParse({ apple: { id: "1234567890" } }).success);

  const validYoutube = YouTubeMediaSchema.safeParse({ id: "dQw4w9WgXcQ", kind: "official-video", start: 10, end: 90 });
  assert(validYoutube.success);

  const equalBounds = YouTubeMediaSchema.safeParse({ id: "dQw4w9WgXcQ", kind: "art-track", start: 30, end: 30 });
  assert(!equalBounds.success);
  assert(equalBounds.error.issues.some(({ path }) => path.join(".") === "end"));

  const reversedBounds = YouTubeMediaSchema.safeParse({ id: "dQw4w9WgXcQ", kind: "other", start: 40, end: 20 });
  assert(!reversedBounds.success);
  assert(reversedBounds.error.issues.some(({ path }) => path.join(".") === "end"));
});

test("catalogWarnings flags recordings with inconsistent Spotify links", () => {
  const sample = structuredClone(catalog);
  const first = sample.appearances.find((appearance) => appearance.media.spotify);
  assert(first);
  sample.appearances.push({
    ...structuredClone(first),
    position: 999,
    media: {},
  });
  const warnings = catalogWarnings(sample);
  assert(warnings.some((warning) => warning.includes(first.recordingId)));
});

test("GTA VI talk stations have no setlists", () => {
  const talk = gtaVi.stations.filter(({ kind }) => kind === "talk");
  assert.deepEqual(talk.map(({ id }) => id), ["gta-vi/the-wipe", "gta-vi/wktt-talk-radio"]);
  for (const station of talk) {
    assert(!gtaVi.playlists.some(({ stationId }) => stationId === station.id));
  }
});

test("a GTA VI recording can repeat across a station's credited setlists", () => {
  const recording = gtaVi.recordings.find(({ title, artistCredit }) => title === "All There" && artistCredit === "Jeezy ft. Bankroll Fresh");
  assert(recording);
  const playlistIds = gtaVi.appearances.filter(({ recordingId }) => recordingId === recording.id).map(({ playlistId }) => playlistId);
  assert.deepEqual(playlistIds.sort(), [
    "gta-vi/vice-city-rap-radio/playlists/bodega-the-dj",
    "gta-vi/vice-city-rap-radio/playlists/original-lineup",
  ]);
});

test("GTA VI playlist positions run from 1 without gaps", () => {
  for (const playlist of gtaVi.playlists) {
    const positions = gtaVi.appearances
      .filter(({ playlistId }) => playlistId === playlist.id)
      .map(({ position }) => position)
      .sort((a, b) => a - b);
    assert(positions.length > 0, playlist.id);
    assert.deepEqual(positions, positions.map((_, index) => index + 1), playlist.id);
  }
});

test("the GTA VI local station has an undated first appearance", () => {
  const playlist = gtaVi.playlists.find(({ stationId }) => stationId === "gta-vi/thrillbilly-mud-club-radio");
  assert(playlist);
  const release = gtaVi.releases.find(({ id }) => id === playlist.releaseId);
  assert.equal(release?.date, null);
});
