import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { CatalogIdSchema, CatalogSchema, YouTubeMediaSchema } from "../../src/catalog.ts";
import type { AppearanceMedia, YouTubeMedia } from "../../src/catalog.ts";

const CATALOG_FILES = new Map<string, string>([
  ["gta-v", "data/catalog.json"],
  ["gta-iv", "data/gta-iv.json"],
  ["gta-san-andreas", "data/gta-san-andreas.json"],
  ["gta-vice-city", "data/gta-vice-city.json"],
  ["gta-iii", "data/gta-iii.json"],
  ["gta-vi", "data/gta-vi.json"],
]);

const MatchEvidenceSchema = z.strictObject({
  oembedTitle: z.string(),
  channel: z.string(),
  checkedAt: z.iso.datetime({ offset: true }),
  embeddable: z.boolean(),
});

const MatchEntrySchema = z.strictObject({
  recordingId: CatalogIdSchema,
  playlistId: CatalogIdSchema.nullable(),
  title: z.string().trim().min(1),
  artist: z.string().trim().min(1),
  youtube: YouTubeMediaSchema.nullable(),
  evidence: MatchEvidenceSchema.nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  notes: z.string(),
});

const MatchFileSchema = z.strictObject({
  game: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  generatedAt: z.iso.datetime({ offset: true }),
  entries: z.array(MatchEntrySchema),
});

type MatchEntry = z.infer<typeof MatchEntrySchema>;
type MatchFile = z.infer<typeof MatchFileSchema>;

const USAGE = "Usage: node scripts/youtube/apply-matches.ts [--check] <match-file> [<match-file> ...]";

function parseArgs(argv: string[]): { check: boolean; help: boolean; files: string[] } {
  let check = false;
  const files: string[] = [];

  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") {
      return { check: false, help: true, files: [] };
    }
    if (arg === "--check") {
      check = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    } else {
      files.push(resolve(arg));
    }
  }

  if (files.length === 0) {
    throw new Error(`Missing match file argument.\n${USAGE}`);
  }

  return { check, help: false, files };
}

function scopeKey(recordingId: string, playlistId: string): string {
  return `${recordingId}\0${playlistId}`;
}

function canonicalYouTube(media: YouTubeMedia): YouTubeMedia {
  const result: YouTubeMedia = {
    id: media.id,
    kind: media.kind,
  };
  if (media.start !== undefined) result.start = media.start;
  if (media.end !== undefined) result.end = media.end;
  return result;
}

function sameYouTube(a: YouTubeMedia | undefined, b: YouTubeMedia | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.id === b.id && a.kind === b.kind && a.start === b.start && a.end === b.end;
}

function assertVerified(entry: MatchEntry, sourceLabel: string): void {
  if (entry.youtube === null) return;
  if (entry.evidence === null) {
    throw new Error(`${sourceLabel}: non-null YouTube match for ${entry.recordingId} is missing verification evidence`);
  }
  if (!entry.evidence.embeddable) {
    throw new Error(`${sourceLabel}: YouTube match ${entry.youtube.id} for ${entry.recordingId} is not marked embeddable`);
  }
  if (entry.evidence.oembedTitle.trim().length === 0 || entry.evidence.channel.trim().length === 0) {
    throw new Error(`${sourceLabel}: YouTube match ${entry.youtube.id} for ${entry.recordingId} has incomplete oEmbed evidence`);
  }
  if (entry.youtube.kind === "art-track" && !entry.evidence.channel.endsWith(" - Topic")) {
    throw new Error(
      `${sourceLabel}: art-track match ${entry.youtube.id} for ${entry.recordingId} has non-Topic channel "${entry.evidence.channel}"`,
    );
  }
}

async function readMatchFile(filePath: string): Promise<MatchFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Failed to read match file ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const parsed = MatchFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid match file ${filePath}:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

async function main(): Promise<void> {
  const { check, help, files } = parseArgs(process.argv.slice(2));
  if (help) {
    console.log(USAGE);
    return;
  }

  const loaded: Array<{ filePath: string; data: MatchFile }> = [];
  for (const filePath of files) {
    loaded.push({ filePath, data: await readMatchFile(filePath) });
  }

  const game = loaded[0].data.game;
  for (const { filePath, data } of loaded.slice(1)) {
    if (data.game !== game) {
      throw new Error(`Match file ${filePath} targets game "${data.game}", expected "${game}"`);
    }
  }

  const relativeCatalogPath = CATALOG_FILES.get(game);
  if (!relativeCatalogPath) {
    throw new Error(`Unknown game: ${game}`);
  }

  const catalogPath = fileURLToPath(new URL(`../../${relativeCatalogPath}`, import.meta.url));
  const currentText = await readFile(catalogPath, "utf8");
  const catalog = CatalogSchema.parse(JSON.parse(currentText));

  if (!catalog.games.some((entry) => entry.id === game)) {
    throw new Error(`Catalog ${relativeCatalogPath} does not contain game "${game}"`);
  }

  const recordingIds = new Set(catalog.recordings.map((recording) => recording.id));
  const gameStationIds = new Set(
    catalog.stations.filter((station) => station.gameId === game).map((station) => station.id),
  );
  const gamePlaylistIds = new Set(
    catalog.playlists.filter((playlist) => gameStationIds.has(playlist.stationId)).map((playlist) => playlist.id),
  );

  const recordingsInGame = new Set<string>();
  const scopesInGame = new Set<string>();
  for (const appearance of catalog.appearances) {
    if (!gamePlaylistIds.has(appearance.playlistId)) continue;
    recordingsInGame.add(appearance.recordingId);
    scopesInGame.add(scopeKey(appearance.recordingId, appearance.playlistId));
  }

  const recordingMatches = new Map<string, { value: YouTubeMedia | null; source: string }>();
  const playlistOverrides = new Map<string, { value: YouTubeMedia | null; source: string }>();

  for (const { filePath, data } of loaded) {
    data.entries.forEach((entry, index) => {
      const sourceLabel = `${filePath}#entries[${index}]`;

      if (!recordingIds.has(entry.recordingId)) {
        throw new Error(`${sourceLabel}: unknown recording "${entry.recordingId}"`);
      }

      assertVerified(entry, sourceLabel);
      const value = entry.youtube === null ? null : canonicalYouTube(entry.youtube);

      if (entry.playlistId === null) {
        if (!recordingsInGame.has(entry.recordingId)) {
          throw new Error(`${sourceLabel}: recording "${entry.recordingId}" has no appearances in ${game}`);
        }
        const existing = recordingMatches.get(entry.recordingId);
        if (existing) {
          throw new Error(
            `${sourceLabel}: duplicate recording-wide selector for "${entry.recordingId}" (already defined in ${existing.source})`,
          );
        }
        recordingMatches.set(entry.recordingId, { value, source: sourceLabel });
      } else {
        if (!gamePlaylistIds.has(entry.playlistId)) {
          throw new Error(`${sourceLabel}: unknown playlist "${entry.playlistId}" for ${game}`);
        }
        const key = scopeKey(entry.recordingId, entry.playlistId);
        if (!scopesInGame.has(key)) {
          throw new Error(
            `${sourceLabel}: recording "${entry.recordingId}" does not appear in playlist "${entry.playlistId}"`,
          );
        }
        const existing = playlistOverrides.get(key);
        if (existing) {
          throw new Error(
            `${sourceLabel}: duplicate playlist-specific selector for "${entry.recordingId}" in "${entry.playlistId}" (already defined in ${existing.source})`,
          );
        }
        playlistOverrides.set(key, { value, source: sourceLabel });
      }
    });
  }

  let matchedAppearances = 0;
  let clearedAppearances = 0;
  let changedAppearances = 0;

  const updatedAppearances = catalog.appearances.map((appearance) => {
    if (!gamePlaylistIds.has(appearance.playlistId)) {
      return appearance;
    }

    const override = playlistOverrides.get(scopeKey(appearance.recordingId, appearance.playlistId));
    const resolved = override ?? recordingMatches.get(appearance.recordingId);
    if (!resolved) {
      return appearance;
    }

    const nextYouTube = resolved.value ?? undefined;
    if (nextYouTube) matchedAppearances += 1;
    else clearedAppearances += 1;

    if (!sameYouTube(appearance.media.youtube, nextYouTube)) {
      changedAppearances += 1;
    }

    const nextMedia: AppearanceMedia = {};
    if (appearance.media.spotify) nextMedia.spotify = appearance.media.spotify;
    if (nextYouTube) nextMedia.youtube = nextYouTube;

    return {
      playlistId: appearance.playlistId,
      recordingId: appearance.recordingId,
      position: appearance.position,
      media: nextMedia,
      sourceUrl: appearance.sourceUrl,
      notes: appearance.notes,
    };
  });

  const validated = CatalogSchema.parse({
    ...catalog,
    appearances: updatedAppearances,
  });
  const nextText = `${JSON.stringify(validated, null, 2)}\n`;

  if (check) {
    if (nextText !== currentText) {
      throw new Error(
        `${relativeCatalogPath} is out of sync with the provided ${game} match file(s) (${changedAppearances} appearance(s) differ)`,
      );
    }
    console.log(
      `${relativeCatalogPath} matches ${game} YouTube entries (${matchedAppearances} set, ${clearedAppearances} cleared).`,
    );
    return;
  }

  if (nextText !== currentText) {
    const stage = await mkdtemp(join(dirname(catalogPath), ".apply-matches-"));
    try {
      const stagedPath = join(stage, basename(catalogPath));
      await writeFile(stagedPath, nextText, "utf8");
      await rename(stagedPath, catalogPath);
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
  }

  console.log(
    `Applied ${game} YouTube matches to ${relativeCatalogPath}: ${matchedAppearances} set, ${clearedAppearances} cleared, ${changedAppearances} changed.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
