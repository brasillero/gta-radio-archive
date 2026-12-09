#!/usr/bin/env node
// Downloads every station's logo (the catalog's `logoUrl`) and self-hosts a cleaned copy.
// Node built-ins only.
//
//   pnpm fetch:logos            (from web/)
//
// Each download is treated as untrusted:
// - only https://gta.wiki/ URLs are fetched, redirects only within that host, with a generic
//   User-Agent and no cookies or referrer; bodies over 5 MB are refused;
// - the Content-Type and the file's magic bytes must both match the URL's extension;
// - PNGs are fully decoded and re-encoded from pixels (no metadata survives), trimmed of
//   transparent margins and downscaled to at most 256 px on the long side;
// - SVGs are rebuilt from an element allowlist by logo-pipeline/svg.mjs (no script, no
//   foreignObject, no event handlers, no external references).
// A logo that fails any check is left out; the site then shows the generated station mark.
//
// Output: public/station-logos/<game>/<station>.<png|svg> and lib/station-logos.json (station
// id → file, intrinsic size, format and which plate the logo sits on). The whole run happens in
// memory first; nothing is written unless every download completed.

import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, downscale, encodePng, hasPngSignature } from "./logo-pipeline/png.mjs";
import { isRejection, sanitizeSvg } from "./logo-pipeline/svg.mjs";

const WEB = fileURLToPath(new URL("..", import.meta.url));
const DATA = join(WEB, "..", "data");
const OUT_DIR = join(WEB, "public", "station-logos");
const MANIFEST = join(WEB, "lib", "station-logos.json");
const DATA_FILES = ["gta-iii.json", "gta-vice-city.json", "gta-san-andreas.json", "gta-iv.json", "catalog.json", "gta-vi.json"];

const ALLOWED_HOST = "gta.wiki";
const USER_AGENT = "Mozilla/5.0";
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 30_000;
const CONCURRENCY = 4;
const PNG_MAX_SIDE = 256;
/** Alpha at or below this counts as empty margin when trimming a PNG. */
const TRIM_ALPHA = 8;

/**
 * Plate overrides, by station id, for logos whose automatic light/dark estimate is wrong.
 * "light" puts the logo on a pale plate (dark artwork), "dark" on a dark plate (light artwork).
 */
const PLATE_OVERRIDES = {
  // White "CSR" lettering and a pale skyline over a dark magenta base read only on dark.
  "gta-san-andreas/csr-103-9": "dark",
  // The pale grey radio waves above the blue "RADIO X" box vanish on a light plate.
  "gta-san-andreas/radio-x": "dark",
};

const FORMATS = {
  ".png": { format: "png", contentType: "image/png" },
  ".svg": { format: "svg", contentType: "image/svg+xml" },
};

async function readStations() {
  const stations = [];
  for (const file of DATA_FILES) {
    const catalog = JSON.parse(await readFile(join(DATA, file), "utf8"));
    for (const station of catalog.stations) {
      if (!station.logoUrl) continue;
      const prefix = `${station.gameId}/`;
      if (!station.id.startsWith(prefix)) throw new Error(`Station ${station.id} is not in game ${station.gameId}`);
      stations.push({ id: station.id, game: station.gameId, slug: station.id.slice(prefix.length), url: station.logoUrl });
    }
  }
  return stations;
}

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
      headers: { "User-Agent": USER_AGENT, Accept: "image/png,image/svg+xml;q=0.9" },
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
    return { bytes: Buffer.concat(chunks), contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() };
  }
  throw new Error(`too many redirects for ${raw}`);
}

/** Crops fully transparent margins, keeping a hairline of space so antialiased edges survive. */
function trim(image) {
  const { width, height, rgba } = image;
  let top = height, left = width, bottom = -1, right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (rgba[(y * width + x) * 4 + 3] > TRIM_ALPHA) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (bottom < 0) throw new Error("PNG is fully transparent");
  const pad = Math.round(Math.max(width, height) * 0.01);
  top = Math.max(0, top - pad);
  left = Math.max(0, left - pad);
  bottom = Math.min(height - 1, bottom + pad);
  right = Math.min(width - 1, right + pad);
  if (top === 0 && left === 0 && bottom === height - 1 && right === width - 1) return image;
  const w = right - left + 1;
  const h = bottom - top + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) rgba.copy(out, y * w * 4, ((top + y) * width + left) * 4, ((top + y) * width + right + 1) * 4);
  return { width: w, height: h, rgba: out };
}

/** Mean luminance (0..1) of the logo's visible pixels, weighted by alpha. */
function pngLuminance({ width, height, rgba }) {
  let total = 0;
  let weight = 0;
  for (let i = 0; i < width * height; i += 1) {
    const a = rgba[i * 4 + 3] / 255;
    if (a < 0.5) continue;
    const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]].map((c) => c / 255);
    total += (0.2126 * r + 0.7152 * g + 0.0722 * b) * a;
    weight += a;
  }
  return weight ? total / weight : 0;
}

function processPng(bytes) {
  if (!hasPngSignature(bytes)) throw new Error("magic bytes are not PNG");
  const decoded = decodePng(bytes);
  const trimmed = trim(decoded);
  const image = downscale(trimmed, PNG_MAX_SIDE);
  const notes = [];
  if (trimmed !== decoded) notes.push(`trimmed ${decoded.width}x${decoded.height} to ${trimmed.width}x${trimmed.height}`);
  if (image !== trimmed) notes.push(`downscaled to ${image.width}x${image.height}`);
  return { file: encodePng(image), width: image.width, height: image.height, luminance: pngLuminance(image), notes };
}

function processSvg(bytes) {
  if (hasPngSignature(bytes) || bytes.includes(0)) throw new Error("magic bytes are not SVG text");
  const { svg, width, height, notes, luminance } = sanitizeSvg(bytes);
  return { file: svg, width, height, luminance, notes };
}

async function processStation(station) {
  const extension = /\.[a-z]+$/i.exec(new URL(station.url).pathname)?.[0].toLowerCase() ?? "";
  const type = FORMATS[extension];
  if (!type) return { station, rejected: `unsupported extension "${extension}"` };
  const { bytes, contentType } = await download(station.url);
  if (contentType !== type.contentType) return { station, rejected: `Content-Type ${contentType || "(none)"} is not ${type.contentType}` };
  try {
    const result = type.format === "png" ? processPng(bytes) : processSvg(bytes);
    return { station, type, sourceBytes: bytes.length, ...result };
  } catch (error) {
    // Validation failures reject this logo only; network failures above abort the whole run.
    return { station, rejected: isRejection(error) ? `unsafe SVG: ${error.message}` : `invalid ${type.format}: ${error.message}` };
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  }));
  return results;
}

/** Rounds to keep the manifest readable; sizes are only used for aspect ratio and attributes. */
const round = (value) => Math.round(value * 100) / 100;

async function main() {
  const stations = await readStations();
  console.log(`Fetching ${stations.length} station logos from https://${ALLOWED_HOST}/ …`);
  const results = await mapLimit(stations, CONCURRENCY, processStation);

  await rm(OUT_DIR, { recursive: true, force: true });
  const logos = {};
  const rejected = {};
  let svgModified = 0;
  let svgSecurityChanges = 0;
  let totalBytes = 0;
  let sourceBytes = 0;
  for (const result of results) {
    const { station } = result;
    if (result.rejected) {
      rejected[station.id] = result.rejected;
      console.log(`  REJECTED ${station.id}: ${result.rejected}`);
      continue;
    }
    const path = `station-logos/${station.game}/${station.slug}.${result.type.format}`;
    await mkdir(dirname(join(WEB, "public", path)), { recursive: true });
    await writeFile(join(WEB, "public", path), result.file);
    const security = result.notes.filter((note) => typeof note === "object" && note.kind === "security");
    if (result.type.format === "svg" && result.notes.length) svgModified += 1;
    if (security.length) svgSecurityChanges += 1;
    const plate = PLATE_OVERRIDES[station.id] ?? (result.luminance > 0.6 ? "dark" : "light");
    logos[station.id] = {
      src: `/${path}`,
      format: result.type.format,
      width: round(result.width),
      height: round(result.height),
      plate,
      bytes: result.file.length,
      sha256: createHash("sha256").update(result.file).digest("hex"),
      sourceUrl: station.url,
    };
    totalBytes += result.file.length;
    sourceBytes += result.sourceBytes;
    const summary = result.notes
      .map((note) => (typeof note === "string" ? note : `${note.kind}: ${note.message}`))
      .filter((text, index, all) => all.indexOf(text) === index);
    console.log(
      `  ${station.id}: ${result.type.format} ${round(result.width)}x${round(result.height)} ${result.sourceBytes} → ${result.file.length} B, plate ${plate} (luminance ${result.luminance.toFixed(2)})` +
        (summary.length ? `\n      ${summary.slice(0, 8).join("\n      ")}${summary.length > 8 ? `\n      … ${summary.length - 8} more` : ""}` : ""),
    );
  }

  const manifest = { version: 1, source: `https://${ALLOWED_HOST}/`, logos, rejected };
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  const written = (await readdir(OUT_DIR, { recursive: true })).filter((entry) => /\.(png|svg)$/.test(entry)).length;
  console.log(
    `\n${written} logos written (${totalBytes} bytes, from ${sourceBytes} downloaded), ${Object.keys(rejected).length} rejected.` +
      `\nSVGs changed by the sanitizer: ${svgModified} (${svgSecurityChanges} with security-relevant removals).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
