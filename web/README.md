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
