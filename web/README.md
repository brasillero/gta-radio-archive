# GTA Radio Archive web app

A static Next.js site that presents the catalogs in `../data`. Pages are generated at build time from the six JSON files, validated with `CatalogSchema` from `../src/catalog.ts`. The export makes no runtime requests to other hosts.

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
pnpm test:seo
```

`pnpm build` writes the site to `out/`. Serve that directory from the domain root of any static file server that maps a directory to its `index.html`. Routes:

- `/` lists the six games.
- `/games/<game>/` shows a game's stations, modes and release history.
- `/games/<game>/stations/<station>/` shows a station's playlists. Fragments `#playlist-<slug>` and `#track-<slug>-<position>` point at playlists and tracklist rows.
- `/search/` searches titles and artists, using `/search-index.json`.
- `/404.html` is the not-found page.

## Search and sharing

The export includes `/robots.txt`, `/sitemap.xml` and a 1200 × 630 JPEG under `/social/` for each canonical page. The build renders cards from the local game art, station logos and Barlow Condensed font. Run `pnpm test:seo` after a build to check the generated files.

Canonical URLs, image URLs and the player’s copy buttons use the public production origin in `lib/seo.ts`, including on previews. Search filters share the canonical search page. A track link opens its station at the selected row. Link previews show the station because the browser does not send the fragment to the server.

The footer and, when space allows, the header link to this repository using the white Invertocat from the [GitHub Brand Toolkit](https://brand.github.com/foundations/logo).

## Deploy

The site is live at <https://gta-fm.vercel.app>, the Vercel project `gta-fm` (team `lucarampis-projects`), which is connected to the GitHub repository: every push to `main` deploys to production and other branches get previews. The root `vercel.json` drives those builds (install pnpm and both packages, `pnpm --dir web build`, serve `web/out`) and adds the same trailing-slash redirects and headers as `scripts/serve.mjs`. `pnpm deploy:vercel` runs the same build on Vercel for a manual production deploy from your checkout; it needs the Vercel CLI, logged in to the account that owns the project.

## Station logos

Station logos are © Rockstar Games. They come from GTA Wiki (each station's `logoUrl` in `../data`) and are self-hosted here for this private archive, so pages make no requests to other hosts.

The copies live in `public/station-logos/<game>/<station>.<png|svg>`, with `lib/station-logos.json` recording each one's size, plate (light or dark backing) and source URL. To refresh them after the data changes, run:

```sh
pnpm fetch:logos   # download, validate and rewrite every logo and the manifest
pnpm test:logos    # tests for the PNG and SVG sanitizers
```

`scripts/fetch-logos.mjs` treats every download as untrusted: it checks the Content-Type and magic bytes, re-encodes PNGs from their pixels (trimmed, at most 256 px), and rebuilds SVGs from an allowlist with no script, event handlers or external references. A logo that fails is left out and the page shows a generated badge instead, as do stations without a `logoUrl` (in GTA VI, The Vault Radio and The Sniper of La Perle). If a logo sits on the wrong plate, add its station ID to `PLATE_OVERRIDES` in the script. `scripts/serve.mjs` sends a script-blocking Content-Security-Policy with every SVG.

## Game backgrounds

The six full-bleed game world backgrounds are © Rockstar Games. They are official wide-landscape game screenshots sourced from GTA Wiki and self-hosted here for this private archive, so pages make no runtime requests to other hosts:

- **Grand Theft Auto III** — `File:GTATrilogy-GTAIIIde-MicrosoftStore-Screenshot1.jpg`
- **Grand Theft Auto: Vice City** — `File:GTATrilogy-GTAVCde-Playstation5-Screenshot2.jpg`
- **Grand Theft Auto: San Andreas** — `File:GTATrilogy-GTASAde-November102021-Screenshot1.jpg`
- **Grand Theft Auto IV** — `File:Algonquin-GTAIV-South.png`
- **Grand Theft Auto V** — `File:LosSantos-GTAV-PC.jpg`
- **Grand Theft Auto VI** — `File:OfficialScreenshots-GTAVI-PromotionalWebsite-ViceCity-SS1.jpg`

Responsive 1920 px and 960 px copies live in `public/game-art/<game-slug>.<ext>` and `public/game-art/<game-slug>-960.<ext>`, with `lib/game-art.json` recording each one's paths, dimensions, focal point (`objectPosition`), SHA-256 hashes and GTA Wiki source URLs. To refresh them, run:

```sh
pnpm fetch:game-art   # download, validate and rewrite all six game backgrounds and the manifest
```

`scripts/fetch-game-art.mjs` uses Node built-ins only, fetches exclusively from `https://gta.wiki/`, and treats every download as untrusted: it verifies Content-Type and magic bytes (JPEG, PNG or WebP only), strips JPEG metadata segments (EXIF/XMP/COM) and trailing data after EOI, re-encodes PNGs from pixels via `scripts/logo-pipeline/png.mjs`, and validates WebP headers and dimensions. If an asset is missing or fails to load in the browser, `WorldScene` falls back to the original SVG world diorama.
