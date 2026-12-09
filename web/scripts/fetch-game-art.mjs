#!/usr/bin/env node
// Downloads each game's official landscape background artwork from GTA Wiki and self-hosts
// responsive 1920px and 960px copies. Node built-ins only.
//
//   pnpm fetch:game-art            (from web/)
//
// Each download is treated as untrusted:
// - only https://gta.wiki/ URLs are fetched, redirects only within that host, with a generic
//   User-Agent and no cookies or referrer; bodies over 12 MB are refused;
// - Content-Type, URL extension and magic bytes must all agree (JPEG, PNG or WebP only; no SVG);
// - PNGs are fully decoded and re-encoded from pixels via logo-pipeline/png.mjs (no metadata survives);
// - JPEGs have their marker structure validated, dimensions parsed from SOF, and untrusted metadata
//   segments (EXIF/XMP/COM) and trailing bytes after EOI stripped;
// - WebP files have their RIFF/WEBP header and VP8/VP8L/VP8X dimensions validated.
//
// Output:
//   public/game-art/<game-slug>.<ext>       (1920px wide)
//   public/game-art/<game-slug>-960.<ext>   (960px wide)
//   lib/game-art.json                       (manifest with paths, sizes, focal points and source URLs)
//
// The whole run happens in memory first; nothing is written unless every download succeeds.

import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, encodePng, hasPngSignature } from "./logo-pipeline/png.mjs";

const WEB = fileURLToPath(new URL("..", import.meta.url));
const OUT_DIR = join(WEB, "public", "game-art");
const MANIFEST = join(WEB, "lib", "game-art.json");

const ALLOWED_HOST = "gta.wiki";
const USER_AGENT = "Mozilla/5.0";
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 30_000;
const MAX_SIDE = 8192;
const MAX_PIXELS = 16_000_000;

const ALLOWED_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Official Rockstar Games wide-landscape screenshots hosted on GTA Wiki, one per game world.
 * MediaWiki thumbnail URLs on gta.wiki provide deterministic 1920px and 960px responsive renditions.
 */
const GAME_ART_SOURCES = [
  {
    id: "gta-iii",
    file: "GTATrilogy-GTAIIIde-MicrosoftStore-Screenshot1.jpg",
    objectPosition: "55% 48%",
    alt: "Grand Theft Auto III — rain-soaked elevated train in Liberty City at night",
  },
  {
    id: "gta-vice-city",
    file: "GTATrilogy-GTAVCde-Playstation5-Screenshot2.jpg",
    objectPosition: "60% 66%",
    alt: "Grand Theft Auto: Vice City — Ocean Drive and the neon Ocean View Hotel at sunset",
  },
  {
    id: "gta-san-andreas",
    file: "GTATrilogy-GTASAde-November102021-Screenshot1.jpg",
    objectPosition: "58% 22%",
    alt: "Grand Theft Auto: San Andreas — convertible cruising beneath the Vinewood sign at dusk",
  },
  {
    id: "gta-iv",
    file: "Algonquin-GTAIV-South.png",
    objectPosition: "55% 48%",
    alt: "Grand Theft Auto IV — Algonquin skyline and Statue of Happiness in Liberty City at dusk",
  },
  {
    id: "gta-v",
    file: "LosSantos-GTAV-PC.jpg",
    objectPosition: "52% 42%",
    alt: "Grand Theft Auto V — Downtown Los Santos skyline and freeway at twilight",
  },
  {
    id: "gta-vi",
    file: "OfficialScreenshots-GTAVI-PromotionalWebsite-ViceCity-SS1.jpg",
    objectPosition: "56% 46%",
    alt: "Grand Theft Auto VI — an airplane flies over the illuminated Vice City sign at dusk",
  },
];

function checkUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.hostname !== ALLOWED_HOST || url.username || url.password || url.port) {
    throw new Error(`refusing to fetch ${raw}: only https://${ALLOWED_HOST}/ is allowed`);
  }
  return url;
}

async function download(raw) {
  let url = checkUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "User-Agent": USER_AGENT, Accept: "image/webp,image/jpeg,image/png;q=0.9" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`redirect without a location from ${url}`);
      url = checkUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES) throw new Error(`${url} is larger than ${MAX_BYTES} bytes`);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error(`${url} is larger than ${MAX_BYTES} bytes`);
      chunks.push(chunk);
    }
    return {
      bytes: Buffer.concat(chunks),
      contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(),
    };
  }
  throw new Error(`too many redirects for ${raw}`);
}

function checkDimensions(width, height, label) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new Error(`${label} dimensions ${width}x${height} out of range`);
  }
}

/**
 * Validates a JPEG's marker stream, extracts SOF dimensions, strips untrusted metadata segments
 * (EXIF, XMP, Adobe/other APPn, COM comments) and drops any trailing bytes after EOI.
 */
function processJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("magic bytes are not JPEG");
  }
  const kept = [Buffer.from([0xff, 0xd8])];
  let offset = 2;
  let width = 0;
  let height = 0;
  let stripped = 0;
  let sawEoi = false;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error(`unexpected JPEG byte 0x${bytes[offset].toString(16)} at offset ${offset}`);
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) throw new Error("truncated JPEG marker");
    const marker = bytes[offset];
    offset += 1;

    if (marker === 0xd9) {
      kept.push(Buffer.from([0xff, 0xd9]));
      sawEoi = true;
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(Buffer.from([0xff, marker]));
      continue;
    }

    if (offset + 2 > bytes.length) throw new Error("truncated JPEG segment length");
    const segLen = bytes.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > bytes.length) {
      throw new Error(`invalid JPEG segment length ${segLen} for marker 0xff${marker.toString(16)}`);
    }
    const segment = bytes.subarray(offset - 2, offset + segLen);

    // SOF0 / SOF1 / SOF2 frame headers carry image dimensions.
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (segLen < 8) throw new Error("truncated JPEG SOF segment");
      height = bytes.readUInt16BE(offset + 3);
      width = bytes.readUInt16BE(offset + 5);
    }

    if (marker === 0xda) {
      // SOS header + entropy-coded scan until EOI (0xFF 0xD9), skipping stuffed 0xFF 0x00 and RSTn.
      const scanStart = offset - 2;
      let pos = offset + segLen;
      let foundEnd = -1;
      while (pos + 1 < bytes.length) {
        if (bytes[pos] !== 0xff) {
          pos += 1;
          continue;
        }
        let next = pos + 1;
        while (next < bytes.length && bytes[next] === 0xff) next += 1;
        if (next >= bytes.length) break;
        const m = bytes[next];
        if (m === 0x00 || (m >= 0xd0 && m <= 0xd7)) {
          pos = next + 1;
          continue;
        }
        if (m === 0xd9) {
          foundEnd = next + 1;
          sawEoi = true;
          break;
        }
        // Progressive JPEGs have additional DHT/SOS segments between scans.
        kept.push(bytes.subarray(scanStart, pos));
        offset = pos;
        foundEnd = -2;
        break;
      }
      if (foundEnd === -2) continue;
      if (foundEnd < 0) throw new Error("JPEG missing EOI marker");
      kept.push(bytes.subarray(scanStart, foundEnd));
      break;
    }

    // Strip untrusted metadata segments (APP1..APP15 except APP2 ICC_PROFILE, plus COM comments).
    const isApp0 = marker === 0xe0;
    const isIcc = marker === 0xe2 && segLen > 14 && bytes.toString("ascii", offset + 2, offset + 14) === "ICC_PROFILE\0";
    const isUntrustedMeta = (marker >= 0xe1 && marker <= 0xef && !isIcc) || marker === 0xfe;
    if (isUntrustedMeta && !isApp0) {
      stripped += 1;
    } else {
      kept.push(segment);
    }
    offset += segLen;
  }

  if (!sawEoi) throw new Error("JPEG did not end with EOI");
  checkDimensions(width, height, "JPEG");
  const file = Buffer.concat(kept);
  const notes = stripped > 0 ? [`stripped ${stripped} metadata segment(s)`] : [];
  return { file, width, height, notes };
}

function processPng(bytes) {
  if (!hasPngSignature(bytes)) throw new Error("magic bytes are not PNG");
  const decoded = decodePng(bytes);
  checkDimensions(decoded.width, decoded.height, "PNG");
  const file = encodePng(decoded);
  return { file, width: decoded.width, height: decoded.height, notes: ["re-encoded from pixels"] };
}

function processWebp(bytes) {
  if (
    bytes.length < 30 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error("magic bytes are not WebP");
  }
  const riffSize = bytes.readUInt32LE(4);
  if (riffSize + 8 > bytes.length) throw new Error("truncated WebP RIFF container");
  const chunkType = bytes.toString("ascii", 12, 16);
  let width = 0;
  let height = 0;
  if (chunkType === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) throw new Error("invalid VP8 keyframe");
    width = bytes.readUInt16LE(26) & 0x3fff;
    height = bytes.readUInt16LE(28) & 0x3fff;
  } else if (chunkType === "VP8L") {
    if (bytes[20] !== 0x2f) throw new Error("invalid VP8L signature");
    const bits = bytes.readUInt32LE(21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >> 14) & 0x3fff) + 1;
  } else if (chunkType === "VP8X") {
    width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
  } else {
    throw new Error(`unsupported WebP chunk "${chunkType}"`);
  }
  checkDimensions(width, height, "WebP");
  return { file: bytes.subarray(0, riffSize + 8), width, height, notes: [] };
}

async function fetchVariant(url) {
  const { bytes, contentType } = await download(url);
  const format = ALLOWED_TYPES[contentType];
  if (!format) {
    throw new Error(`unsupported Content-Type "${contentType || "(none)"}" for ${url} (expected JPEG, PNG or WebP)`);
  }
  let processed;
  if (format === "jpg") processed = processJpeg(bytes);
  else if (format === "png") processed = processPng(bytes);
  else processed = processWebp(bytes);
  return { ...processed, format, sourceBytes: bytes.length, fetchUrl: url };
}

async function processGame(entry) {
  const encodedFile = encodeURIComponent(entry.file);
  const pageUrl = `https://${ALLOWED_HOST}/w/File:${encodedFile}`;
  const sourceUrl = `https://${ALLOWED_HOST}/images/${encodedFile}`;
  const url1920 = `https://${ALLOWED_HOST}/images/thumb/${encodedFile}/1920px-${encodedFile}`;
  const url960 = `https://${ALLOWED_HOST}/images/thumb/${encodedFile}/960px-${encodedFile}`;

  const [full, small] = await Promise.all([fetchVariant(url1920), fetchVariant(url960)]);
  return { entry, pageUrl, sourceUrl, full, small };
}

async function main() {
  console.log(`Fetching artwork for ${GAME_ART_SOURCES.length} games from https://${ALLOWED_HOST}/ …`);
  const results = await Promise.all(GAME_ART_SOURCES.map(processGame));

  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  const games = {};
  let totalBytes = 0;

  for (const { entry, pageUrl, sourceUrl, full, small } of results) {
    const path1920 = `game-art/${entry.id}.${full.format}`;
    const path960 = `game-art/${entry.id}-960.${small.format}`;
    await writeFile(join(WEB, "public", path1920), full.file);
    await writeFile(join(WEB, "public", path960), small.file);

    games[entry.id] = {
      src: `/${path1920}`,
      src960: `/${path960}`,
      format: full.format,
      format960: small.format,
      width: full.width,
      height: full.height,
      width960: small.width,
      height960: small.height,
      bytes: full.file.length,
      bytes960: small.file.length,
      sha256: createHash("sha256").update(full.file).digest("hex"),
      sha256_960: createHash("sha256").update(small.file).digest("hex"),
      objectPosition: entry.objectPosition,
      alt: entry.alt,
      pageUrl,
      sourceUrl,
      fetchUrl1920: full.fetchUrl,
      fetchUrl960: small.fetchUrl,
    };

    totalBytes += full.file.length + small.file.length;
    console.log(
      `  ${entry.id}: ${full.format} ${full.width}x${full.height} (${(full.file.length / 1024).toFixed(1)} KB, from ${(full.sourceBytes / 1024).toFixed(1)} KB)` +
        ` + ${small.format} ${small.width}x${small.height} (${(small.file.length / 1024).toFixed(1)} KB)` +
        (full.notes.length ? ` [${full.notes.join(", ")}]` : ""),
    );
  }

  const manifest = { version: 1, source: `https://${ALLOWED_HOST}/`, games };
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\nWrote ${results.length * 2} files (${(totalBytes / 1024).toFixed(1)} KB total) and ${MANIFEST}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
