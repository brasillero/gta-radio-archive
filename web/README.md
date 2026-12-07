# GTA Radio Archive web app

A static Next.js site that presents the catalogs in `../data`. Pages are generated at build time from the five JSON files, validated with `CatalogSchema` from `../src/catalog.ts`. The export makes no runtime requests to other hosts.

## Build

Install the root package first, because `../src/catalog.ts` imports `zod` from it.

```sh
cd ..
pnpm install --frozen-lockfile
cd web
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm build
```

`pnpm build` writes the site to `out/`. Serve that directory from the domain root of any static file server that maps a directory to its `index.html`. Routes:

- `/` lists the five games.
- `/games/<game>/` shows a game's stations, modes and release history.
- `/games/<game>/stations/<station>/` shows a station's playlists. Fragments `#playlist-<slug>` and `#track-<slug>-<position>` point at playlists and tracklist rows.
- `/search/` searches titles and artists, using `/search-index.json`.
- `/404.html` is the not-found page.

## Station logos

Station logos are © Rockstar Games. They come from GTA Wiki (each station's `logoUrl` in `../data`) and are self-hosted here for this private archive, so pages make no requests to other hosts.

The copies live in `public/station-logos/<game>/<station>.<png|svg>`, with `lib/station-logos.json` recording each one's size, plate (light or dark backing) and source URL. To refresh them after the data changes, run:

```sh
pnpm fetch:logos   # download, validate and rewrite every logo and the manifest
pnpm test:logos    # tests for the PNG and SVG sanitizers
```

`scripts/fetch-logos.mjs` treats every download as untrusted: it checks the Content-Type and magic bytes, re-encodes PNGs from their pixels (trimmed, at most 256 px), and rebuilds SVGs from an allowlist with no script, event handlers or external references. A logo that fails is left out and the page shows a generated badge instead. If a logo sits on the wrong plate, add its station ID to `PLATE_OVERRIDES` in the script. `scripts/serve.mjs` sends a script-blocking Content-Security-Policy with every SVG.
