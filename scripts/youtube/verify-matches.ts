import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

type YoutubeKind = "art-track" | "official-video" | "other";
type Confidence = "high" | "medium" | "low";

interface YoutubeMatch {
  id: string;
  kind: YoutubeKind;
  start?: number;
  end?: number;
}

interface MatchEvidence {
  oembedTitle: string;
  channel: string;
  checkedAt: string;
  embeddable: boolean;
}

interface MatchEntry {
  recordingId: string;
  playlistId: string | null;
  title: string;
  artist: string;
  youtube: YoutubeMatch | null;
  evidence: MatchEvidence | null;
  confidence: Confidence;
  notes: string;
}

interface MatchFile {
  game: string;
  generatedAt: string;
  entries: MatchEntry[];
}

interface YoutubeOEmbedResponse {
  title?: unknown;
  author_name?: unknown;
}

interface EntryFlag {
  severity: "error" | "warn";
  code: string;
  message: string;
}

interface VerificationResult {
  entry: MatchEntry;
  index: number;
  httpStatus: number | null;
  flags: EntryFlag[];
}

const REQUEST_INTERVAL_MS = 200; // ~5 requests/second
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

const SUSPECT_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "live", pattern: /\blive\b/i },
  { label: "cover", pattern: /\bcover\b/i },
  { label: "remix", pattern: /\bremix\b/i },
  { label: "sped up", pattern: /\bsped\s*up\b/i },
  { label: "slowed", pattern: /\bslowed\b/i },
  { label: "nightcore", pattern: /\bnightcore\b/i },
  { label: "lyrics", pattern: /\blyrics?\b/i },
  { label: "full album", pattern: /\bfull\s+album\b/i },
  { label: "karaoke", pattern: /\bkaraoke\b/i },
  { label: "tribute", pattern: /\btribute\b/i },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function normalizeForComparison(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    // Strip parenthetical or bracketed feat./ft./featuring credits
    .replace(/[\(\[]\s*(?:feat\.?|ft\.?|featuring)\b[^\)\]]*[\)\]]/gi, " ")
    // Strip trailing feat./ft./featuring credits
    .replace(/\b(?:feat\.?|ft\.?|featuring)\b.*$/gi, " ")
    // Normalize apostrophes/quotes away before replacing other punctuation with spaces
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleMatches(recordingTitle: string, oembedTitle: string): boolean {
  const normRecording = normalizeForComparison(recordingTitle);
  const normOembed = normalizeForComparison(oembedTitle);
  if (!normRecording) {
    return true;
  }
  return normOembed.includes(normRecording);
}

function findSuspectWords(recordingTitle: string, oembedTitle: string): string[] {
  const normRecording = normalizeForComparison(recordingTitle);
  const normOembed = normalizeForComparison(oembedTitle);
  const found: string[] = [];

  for (const { label, pattern } of SUSPECT_PATTERNS) {
    if (pattern.test(normOembed) && !pattern.test(normRecording)) {
      found.push(label);
    }
  }
  return found;
}

function parseArgs(argv: string[]): { filePath: string; write: boolean; strict: boolean } {
  let filePath: string | null = null;
  let write = false;
  let strict = false;

  for (const arg of argv) {
    if (arg === "--write") {
      write = true;
    } else if (arg === "--strict") {
      strict = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log("Usage: node scripts/youtube/verify-matches.ts <file> [--write] [--strict]");
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (filePath === null) {
      filePath = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  if (!filePath) {
    throw new Error("Missing required <file> argument. Usage: node scripts/youtube/verify-matches.ts <file> [--write]");
  }

  return { filePath: resolve(filePath), write, strict };
}

async function fetchOEmbed(videoId: string): Promise<{
  status: number | null;
  title: string | null;
  authorName: string | null;
  errorMessage: string | null;
}> {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": "gta-radio-archive-verifier/1.0",
        accept: "application/json",
      },
    });

    if (response.status !== 200) {
      return {
        status: response.status,
        title: null,
        authorName: null,
        errorMessage: null,
      };
    }

    const payload = (await response.json()) as YoutubeOEmbedResponse;
    return {
      status: 200,
      title: typeof payload.title === "string" ? payload.title : "",
      authorName: typeof payload.author_name === "string" ? payload.author_name : "",
      errorMessage: null,
    };
  } catch (error) {
    return {
      status: null,
      title: null,
      authorName: null,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main(): Promise<void> {
  const { filePath, write, strict } = parseArgs(process.argv.slice(2));
  const raw = await readFile(filePath, "utf8");
  const data = JSON.parse(raw) as MatchFile;

  if (!Array.isArray(data.entries)) {
    throw new Error(`Invalid match file: "entries" must be an array in ${filePath}`);
  }

  const results: VerificationResult[] = [];
  let lastRequestAt = 0;

  const counts = {
    total: data.entries.length,
    artTrack: 0,
    officialVideo: 0,
    other: 0,
    nullMatches: 0,
    http200: 0,
    embeddingDisabled: 0,
    invalidOrRemoved: 0,
    otherHttpOrNetworkErrors: 0,
    artTrackChannelMismatch: 0,
    titleMismatch: 0,
    suspectWords: 0,
    confidenceHigh: 0,
    confidenceMedium: 0,
    confidenceLow: 0,
  };

  for (let i = 0; i < data.entries.length; i += 1) {
    const entry = data.entries[i];
    const flags: EntryFlag[] = [];

    if (entry.confidence === "high") counts.confidenceHigh += 1;
    else if (entry.confidence === "medium") counts.confidenceMedium += 1;
    else if (entry.confidence === "low") counts.confidenceLow += 1;

    if (entry.youtube === null) {
      counts.nullMatches += 1;
      if (write) {
        entry.evidence = null;
      }
      results.push({ entry, index: i, httpStatus: null, flags });
      continue;
    }

    if (entry.youtube.kind === "art-track") counts.artTrack += 1;
    else if (entry.youtube.kind === "official-video") counts.officialVideo += 1;
    else counts.other += 1;

    if (!YOUTUBE_ID_RE.test(entry.youtube.id)) {
      flags.push({
        severity: "error",
        code: "invalid-id",
        message: `YouTube ID "${entry.youtube.id}" is not 11 valid characters`,
      });
      counts.invalidOrRemoved += 1;
      results.push({ entry, index: i, httpStatus: null, flags });
      continue;
    }

    const now = Date.now();
    const waitMs = REQUEST_INTERVAL_MS - (now - lastRequestAt);
    if (lastRequestAt > 0 && waitMs > 0) {
      await sleep(waitMs);
    }
    lastRequestAt = Date.now();

    const checkedAt = new Date().toISOString();
    const oembed = await fetchOEmbed(entry.youtube.id);

    if (oembed.status === 200 && oembed.title !== null && oembed.authorName !== null) {
      counts.http200 += 1;

      if (write) {
        entry.evidence = {
          oembedTitle: oembed.title,
          channel: oembed.authorName,
          checkedAt,
          embeddable: true,
        };
      }

      if (entry.youtube.kind === "art-track" && !oembed.authorName.endsWith(" - Topic")) {
        counts.artTrackChannelMismatch += 1;
        flags.push({
          severity: "error",
          code: "art-track-channel",
          message: `kind is "art-track" but channel "${oembed.authorName}" does not end in " - Topic"`,
        });
      }

      if (!titleMatches(entry.title, oembed.title)) {
        counts.titleMismatch += 1;
        flags.push({
          severity: "warn",
          code: "title-mismatch",
          message: `oEmbed title "${oembed.title}" does not contain song title "${entry.title}"`,
        });
      }

      const suspect = findSuspectWords(entry.title, oembed.title);
      if (suspect.length > 0) {
        counts.suspectWords += 1;
        flags.push({
          severity: "warn",
          code: "suspect-words",
          message: `oEmbed title "${oembed.title}" contains suspect word(s): ${suspect.join(", ")}`,
        });
      }
    } else if (oembed.status === 401 || oembed.status === 403) {
      counts.embeddingDisabled += 1;
      if (write) {
        entry.evidence = {
          oembedTitle: "",
          channel: "",
          checkedAt,
          embeddable: false,
        };
      }
      flags.push({
        severity: "error",
        code: "embedding-disabled",
        message: `HTTP ${oembed.status} (embedding disabled — reject)`,
      });
    } else if (oembed.status === 400 || oembed.status === 404) {
      counts.invalidOrRemoved += 1;
      if (write) {
        entry.evidence = {
          oembedTitle: "",
          channel: "",
          checkedAt,
          embeddable: false,
        };
      }
      flags.push({
        severity: "error",
        code: "not-found",
        message: `HTTP ${oembed.status} (invalid or removed video)`,
      });
    } else {
      counts.otherHttpOrNetworkErrors += 1;
      flags.push({
        severity: "error",
        code: "http-error",
        message: oembed.status !== null
          ? `Unexpected HTTP ${oembed.status}`
          : `Network error: ${oembed.errorMessage ?? "unknown error"}`,
      });
    }

    results.push({ entry, index: i, httpStatus: oembed.status, flags });
  }

  if (write) {
    await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  }

  const flagged = results.filter((r) => r.flags.length > 0);
  const errorCount = results.filter((r) => r.flags.some((f) => f.severity === "error")).length;
  const warnCount = results.filter((r) => r.flags.every((f) => f.severity === "warn") && r.flags.length > 0).length;

  console.log(`Verification report for ${data.game} (${filePath})`);
  console.log(
    `Entries: ${counts.total} | matched: ${counts.total - counts.nullMatches} ` +
      `(art-track: ${counts.artTrack}, official-video: ${counts.officialVideo}, other: ${counts.other}) | null: ${counts.nullMatches}`,
  );
  console.log(
    `Confidence: high=${counts.confidenceHigh}, medium=${counts.confidenceMedium}, low=${counts.confidenceLow}`,
  );
  console.log(
    `oEmbed checks: 200=${counts.http200}, 401/403(non-embeddable)=${counts.embeddingDisabled}, ` +
      `400/404(invalid/removed)=${counts.invalidOrRemoved}, other-err=${counts.otherHttpOrNetworkErrors}`,
  );
  console.log(
    `Flags: art-track-channel=${counts.artTrackChannelMismatch}, title-mismatch=${counts.titleMismatch}, ` +
      `suspect-words=${counts.suspectWords} | entries with errors=${errorCount}, warnings-only=${warnCount}`,
  );

  if (flagged.length > 0) {
    console.log("\nFlagged entries:");
    for (const item of flagged) {
      const id = item.entry.youtube?.id ?? "null";
      const kind = item.entry.youtube?.kind ?? "null";
      console.log(
        `  [${item.index + 1}] ${item.entry.recordingId} — ${item.entry.artist} – ${item.entry.title} (${kind}, ${id})`,
      );
      for (const flag of item.flags) {
        console.log(`      [${flag.severity.toUpperCase()}:${flag.code}] ${flag.message}`);
      }
    }
  } else {
    console.log("\nNo flags.");
  }

  if (write) {
    console.log(`\nWrote updated oEmbed evidence to ${filePath}`);
  }

  if (errorCount > 0 || (strict && warnCount > 0)) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
