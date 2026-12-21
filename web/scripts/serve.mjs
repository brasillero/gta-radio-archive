#!/usr/bin/env node
// Serves the static export in web/out with compression and caching. Node built-ins only.
//
//   node scripts/serve.mjs [port]     (or PORT=4180 node scripts/serve.mjs; default 4180)
//
// - Directories serve their index.html; a directory requested without a trailing slash
//   redirects (301) to the slash form, as Go's http.FileServer does.
// - Text responses are compressed with brotli or gzip, negotiated from Accept-Encoding,
//   with Vary: Accept-Encoding. Compressed bodies are cached in memory per file version.
// - /_next/static/ is cached for a year as immutable; everything else is revalidated.
// - Missing paths get the exported 404.html with status 404.
// - Every response is nosniff; SVG files also get a Content-Security-Policy that blocks script
//   and external loads when one is opened directly.
// - Binds to 127.0.0.1 only.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";

const ROOT = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const HOST = "127.0.0.1";
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4180);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`Invalid port: ${process.argv[2] ?? process.env.PORT}`);
  process.exit(1);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

const SVG_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".xml", ".txt", ".svg", ".ico", ".map"]);
const MIN_COMPRESS_BYTES = 512;

/** Compressed bodies keyed by path and encoding, each tagged with the file version it came from. */
const compressedCache = new Map();

/** Picks br, then gzip, honouring q=0 exclusions; returns null for identity. */
function negotiateEncoding(header) {
  if (!header) return null;
  const accepted = new Map();
  for (const part of header.split(",")) {
    const [token, ...params] = part.trim().toLowerCase().split(";");
    if (!token) continue;
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    accepted.set(token, q ? Number(q.slice(2)) : 1);
  }
  const allows = (name) => {
    const q = accepted.has(name) ? accepted.get(name) : accepted.get("*");
    return q !== undefined && q > 0;
  };
  if (allows("br")) return "br";
  if (allows("gzip")) return "gzip";
  return null;
}

function compress(body, encoding) {
  if (encoding === "br") {
    return brotliCompressSync(body, {
      params: {
        [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
        [zlibConstants.BROTLI_PARAM_SIZE_HINT]: body.length,
      },
    });
  }
  return gzipSync(body, { level: 9 });
}

/** Maps a URL path to a file inside ROOT, or null when it would escape ROOT. */
function resolveInsideRoot(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const target = resolve(join(ROOT, decoded));
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return null;
  return target;
}

async function fileInfo(path) {
  try {
    return await stat(path);
  } catch {
    return null;
  }
}

function cacheControlFor(pathname, ext) {
  if (pathname.startsWith("/_next/static/")) return "public, max-age=31536000, immutable";
  if (ext === ".html") return "no-cache";
  // Game art and station logos change only with a new release; a day keeps page switches from
  // revalidating dozens of images, and stale-while-revalidate refreshes them in the background.
  if (/^\/(game-art|station-logos)\//.test(pathname)) return "public, max-age=86400, stale-while-revalidate=604800";
  return "public, max-age=0, must-revalidate";
}

async function send(req, res, filePath, info, status, pathname) {
  const ext = extname(filePath).toLowerCase();
  const headers = {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "Cache-Control": status === 200 ? cacheControlFor(pathname, ext) : "no-cache",
    "Last-Modified": info.mtime.toUTCString(),
    "X-Content-Type-Options": "nosniff",
  };
  // An SVG opened on its own is a document; this policy keeps it from running script or loading
  // anything except its own embedded rasters, whatever the file contains.
  if (ext === ".svg") headers["Content-Security-Policy"] = SVG_POLICY;
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  if (status === 200) headers.ETag = etag;
  // Set before the 304 branch so revalidation responses carry the same Vary as the 200.
  if (COMPRESSIBLE.has(ext)) headers.Vary = "Accept-Encoding";

  if (status === 200 && req.headers["if-none-match"] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }

  let body = await readFile(filePath);
  if (COMPRESSIBLE.has(ext)) {
    const encoding = body.length >= MIN_COMPRESS_BYTES ? negotiateEncoding(req.headers["accept-encoding"]) : null;
    if (encoding) {
      // One entry per file and encoding, replaced when the file changes, so rebuilds don't grow memory.
      const key = `${filePath}\n${encoding}`;
      const version = `${info.mtimeMs}\n${info.size}`;
      let cached = compressedCache.get(key);
      if (cached?.version !== version) {
        cached = { version, body: compress(body, encoding) };
        compressedCache.set(key, cached);
      }
      body = cached.body;
      headers["Content-Encoding"] = encoding;
    }
  }
  headers["Content-Length"] = body.length;
  res.writeHead(status, headers);
  res.end(req.method === "HEAD" ? undefined : body);
}

async function sendNotFound(req, res) {
  const page = join(ROOT, "404.html");
  const info = await fileInfo(page);
  if (info?.isFile()) {
    await send(req, res, page, info, 404, "/404.html");
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" });
  res.end(req.method === "HEAD" ? undefined : "Not found\n");
}

async function handle(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed\n");
    return;
  }

  const url = new URL(req.url ?? "/", "http://localhost");
  const target = resolveInsideRoot(url.pathname);
  if (!target) {
    await sendNotFound(req, res);
    return;
  }

  const info = await fileInfo(target);
  if (info?.isDirectory()) {
    if (!url.pathname.endsWith("/")) {
      res.writeHead(301, { Location: `${url.pathname}/${url.search}`, "Cache-Control": "no-cache" });
      res.end();
      return;
    }
    const index = join(target, "index.html");
    const indexInfo = await fileInfo(index);
    if (indexInfo?.isFile()) {
      await send(req, res, index, indexInfo, 200, url.pathname);
      return;
    }
    await sendNotFound(req, res);
    return;
  }
  if (info?.isFile()) {
    await send(req, res, target, info, 200, url.pathname);
    return;
  }
  await sendNotFound(req, res);
}

const server = createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Internal server error\n");
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${ROOT} at http://${HOST}:${PORT}/`);
});
