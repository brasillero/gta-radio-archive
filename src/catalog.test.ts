import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CatalogSchema } from "./catalog.ts";

const catalog = CatalogSchema.parse(JSON.parse(await readFile(new URL("../data/catalog.json", import.meta.url), "utf8")));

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

test("malformed dates and Spotify URLs are rejected", () => {
  const invalid = structuredClone(catalog);
  invalid.releases[0].date = "2014-02-30";
  invalid.appearances[0].spotifyUrl = "invalid";
  const validation = CatalogSchema.safeParse(invalid);
  assert(!validation.success);
  const paths = validation.error.issues.map(({ path }) => path.join("."));
  assert(paths.includes("releases.0.date"));
  assert(paths.includes("appearances.0.spotifyUrl"));
});
