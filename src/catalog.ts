import { z } from "zod";

const text = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const CatalogIdSchema = z.string().regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/);
export const SourceUrlSchema = z.url({ protocol: /^https?$/ });
export const SpotifyMediaSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9]{22}$/, "Expected a 22-character Spotify track ID"),
});
export const YouTubeMediaSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Expected an 11-character YouTube video ID"),
  kind: z.enum(["art-track", "official-video", "other"]),
  start: z.int().positive().optional(),
  end: z.int().positive().optional(),
}).refine((v) => v.end === undefined || v.end > (v.start ?? 0), {
  path: ["end"],
  message: "end must be greater than start",
});
export const AppearanceMediaSchema = z.strictObject({
  spotify: SpotifyMediaSchema.optional(),
  youtube: YouTubeMediaSchema.optional(),
});

const gameModeIds = z.array(slug).nonempty();
const sourceUrls = z.array(SourceUrlSchema).nonempty();

export const GameSchema = z.strictObject({
  id: slug,
  name: text,
  modes: z.array(z.strictObject({ id: slug, name: text })).nonempty(),
});

export const StationSchema = z.strictObject({
  id: CatalogIdSchema,
  gameId: slug,
  name: text,
  kind: z.enum(["music", "talk", "custom", "media-player"]),
  modeIds: gameModeIds,
  musicStyle: text,
  hostOrDj: text.nullable(),
  logoUrl: SourceUrlSchema.nullable(),
  sourceUrls,
  notes: text.nullable(),
});

export const ReleaseSchema = z.strictObject({
  id: CatalogIdSchema,
  gameId: slug,
  name: text,
  date: z.iso.date().nullable(),
  scope: text,
  notes: text,
  sourceUrls,
});

export const PlaylistSchema = z.strictObject({
  id: CatalogIdSchema,
  stationId: CatalogIdSchema,
  releaseId: CatalogIdSchema,
  label: text,
  mix: text.nullable(),
  modeIds: gameModeIds,
});

export const RecordingSchema = z.strictObject({
  id: CatalogIdSchema,
  title: text,
  artistCredit: text,
});

export const AppearanceSchema = z.strictObject({
  playlistId: CatalogIdSchema,
  recordingId: CatalogIdSchema,
  position: z.int().positive(),
  media: AppearanceMediaSchema,
  sourceUrl: SourceUrlSchema,
  notes: text.nullable(),
});

function indexById<T extends { id: string }>(
  values: readonly T[],
  path: (string | number)[],
  ctx: z.RefinementCtx,
) {
  const index = new Map<string, T>();
  values.forEach((value, position) => {
    if (index.has(value.id)) {
      ctx.addIssue({
        code: "custom",
        path: [...path, position, "id"],
        message: "Duplicate ID: " + value.id,
      });
    }
    index.set(value.id, value);
  });
  return index;
}

function checkModeIds(
  modeIds: string[],
  allowed: Iterable<string>,
  path: (string | number)[],
  ctx: z.RefinementCtx,
) {
  const valid = new Set(allowed);
  const seen = new Set<string>();
  modeIds.forEach((modeId, position) => {
    if (!valid.has(modeId) || seen.has(modeId)) {
      ctx.addIssue({
        code: "custom",
        path: [...path, position],
        message: seen.has(modeId) ? "Duplicate mode: " + modeId : "Unknown mode: " + modeId,
      });
    }
    seen.add(modeId);
  });
}

export const CatalogSchema = z.strictObject({
  schemaVersion: z.literal(2),
  games: z.array(GameSchema),
  stations: z.array(StationSchema),
  releases: z.array(ReleaseSchema),
  playlists: z.array(PlaylistSchema),
  recordings: z.array(RecordingSchema),
  appearances: z.array(AppearanceSchema),
}).superRefine((catalog, ctx) => {
  const games = indexById(catalog.games, ["games"], ctx);
  const stations = indexById(catalog.stations, ["stations"], ctx);
  const releases = indexById(catalog.releases, ["releases"], ctx);
  const playlists = indexById(catalog.playlists, ["playlists"], ctx);
  const recordings = indexById(catalog.recordings, ["recordings"], ctx);

  catalog.games.forEach((game, index) => {
    indexById(game.modes, ["games", index, "modes"], ctx);
  });

  catalog.stations.forEach((station, index) => {
    const game = games.get(station.gameId);
    if (!game) {
      ctx.addIssue({
        code: "custom",
        path: ["stations", index, "gameId"],
        message: "Unknown game: " + station.gameId,
      });
    } else {
      checkModeIds(station.modeIds, game.modes.map(({ id }) => id), ["stations", index, "modeIds"], ctx);
    }
  });

  catalog.releases.forEach((release, index) => {
    if (!games.has(release.gameId)) {
      ctx.addIssue({
        code: "custom",
        path: ["releases", index, "gameId"],
        message: "Unknown game: " + release.gameId,
      });
    }
  });

  catalog.playlists.forEach((playlist, index) => {
    const station = stations.get(playlist.stationId);
    const release = releases.get(playlist.releaseId);
    if (!station) {
      ctx.addIssue({
        code: "custom",
        path: ["playlists", index, "stationId"],
        message: "Unknown station: " + playlist.stationId,
      });
    } else {
      checkModeIds(playlist.modeIds, station.modeIds, ["playlists", index, "modeIds"], ctx);
    }
    if (!release || (station && release.gameId !== station.gameId)) {
      ctx.addIssue({
        code: "custom",
        path: ["playlists", index, "releaseId"],
        message: release ? "Release and station belong to different games" : "Unknown release: " + playlist.releaseId,
      });
    }
  });

  const positions = new Set<string>();
  catalog.appearances.forEach((appearance, index) => {
    if (!playlists.has(appearance.playlistId)) {
      ctx.addIssue({
        code: "custom",
        path: ["appearances", index, "playlistId"],
        message: "Unknown playlist: " + appearance.playlistId,
      });
    }
    if (!recordings.has(appearance.recordingId)) {
      ctx.addIssue({
        code: "custom",
        path: ["appearances", index, "recordingId"],
        message: "Unknown recording: " + appearance.recordingId,
      });
    }
    const positionKey = appearance.playlistId + ":" + appearance.position;
    if (positions.has(positionKey)) {
      ctx.addIssue({
        code: "custom",
        path: ["appearances", index, "position"],
        message: "Duplicate position in playlist: " + positionKey,
      });
    }
    positions.add(positionKey);
  });
});

export function catalogWarnings(catalog: Catalog): string[] {
  const recordings = new Map(catalog.recordings.map((recording) => [recording.id, recording]));
  const spotifyByRecording = new Map<string, { withSpotify: number; withoutSpotify: number }>();
  for (const appearance of catalog.appearances) {
    const counts = spotifyByRecording.get(appearance.recordingId) ?? { withSpotify: 0, withoutSpotify: 0 };
    if (appearance.media.spotify) counts.withSpotify += 1;
    else counts.withoutSpotify += 1;
    spotifyByRecording.set(appearance.recordingId, counts);
  }
  const warnings: string[] = [];
  for (const [recordingId, counts] of spotifyByRecording) {
    if (counts.withSpotify > 0 && counts.withoutSpotify > 0) {
      const recording = recordings.get(recordingId);
      const label = recording ? `${recording.title} — ${recording.artistCredit} (${recordingId})` : recordingId;
      warnings.push(
        `Recording ${label} has a Spotify link on ${counts.withSpotify} appearance(s) and none on ${counts.withoutSpotify}.`,
      );
    }
  }
  return warnings;
}

export type SpotifyMedia = z.infer<typeof SpotifyMediaSchema>;
export type YouTubeMedia = z.infer<typeof YouTubeMediaSchema>;
export type AppearanceMedia = z.infer<typeof AppearanceMediaSchema>;
export type Game = z.infer<typeof GameSchema>;
export type Station = z.infer<typeof StationSchema>;
export type Release = z.infer<typeof ReleaseSchema>;
export type Playlist = z.infer<typeof PlaylistSchema>;
export type Recording = z.infer<typeof RecordingSchema>;
export type Appearance = z.infer<typeof AppearanceSchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
