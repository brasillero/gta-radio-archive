# GTA Radio Archive

Radio stations, playlists, and music across the Grand Theft Auto series. The first dataset covers GTA V and GTA Online.

[data/catalog.json](data/catalog.json) is the app-ready catalog. [sources/gta-v.xlsx](sources/gta-v.xlsx) is the workbook used to generate the GTA V entries. The workbook includes the embedded logo images. The JSON stores their source URLs.

## Data model

| Collection | Represents |
| --- | --- |
| Games | Game titles and their playable modes |
| Stations | Game-scoped station IDs, styles, hosts, logo URLs, and sources |
| Releases | Launches, edition updates, and playlist rollouts with dates and sources |
| Playlists | A station's edition lineup or mix and the release that introduced it |
| Recordings | Song titles with their credited artists |
| Appearances | A recording in a particular playlist, with a position, Spotify URL, notes, and source |

The collections link by ID. For example, a recording can appear first on the Media Player and later on Radio Los Santos. Each appearance resolves to its own release date. Playlist positions preserve the workbook order. A null date marks an unconfirmed first appearance.

[src/catalog.ts](src/catalog.ts) exports the Zod schemas and their inferred TypeScript types. Parse the JSON with `CatalogSchema.parse(data)` to obtain a typed catalog. Validation checks record shapes, referenced IDs, game and mode relationships, and playlist positions. To add another game, give it its own game and station IDs and add its catalog rows. Recordings can be shared across games.

## Development

Use Node.js 24 or newer and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm check
```

Update the GTA V source workbook, then run `pnpm import:workbook` to regenerate its catalog entries. The importer reconciles each station's track and Spotify counts and each release's track count with the workbook. Entries for other games stay in the catalog. The importer matches exact song titles and artist credits. Preserve remix and edit names in the source titles so those recordings get distinct IDs.

`pnpm validate` checks the catalog alone. `pnpm verify:import` checks that the workbook regenerates the committed GTA V data.
