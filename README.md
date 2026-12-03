# GTA Radio Archive

Radio stations, playlists, and music across the Grand Theft Auto series. Each game has its own JSON catalog.

- [GTA V and GTA Online](data/catalog.json) comes from the [GTA V source workbook](sources/gta-v.xlsx).
- [GTA IV](data/gta-iv.json) covers the original game, The Lost and Damned, The Ballad of Gay Tony, and the stations introduced in the standalone Episodes from Liberty City release. It includes tracks added or removed in the April 2018 licensing update. Sources include [Rockstar’s GTA IV credits](https://media-rockstargames-com.akamaized.net/rockstargames-newsite/img/manuals/en_uk/GTAIV_360_MANUAL_CRED18_ENG.pdf#page=11), [Episodes from Liberty City credits](https://media-rockstargames-com.akamaized.net/rockstargames-newsite/img/manuals/en_uk/GTAEFLC_G4W_MANUAL_CRED18_ENG.pdf#page=11), [Rockstar’s licensing announcement](https://support.rockstargames.com/articles/74vCpWsDvBmzIMFAlutqY6/music-updates-in-grand-theft-auto-iv-the-lost-and-damned-and-the-ballad-of-gay-tony), and [GTA Wiki’s station and track listings](https://gta.wiki/w/Radio_Stations_in_GTA_IV).
- [GTA San Andreas](data/gta-san-andreas.json) covers the original PlayStation 2 radio lineup. Track notes document changes across the mobile ports, the 2014 Steam update, and The Definitive Edition, including cases where sources disagree. The station list includes the custom User Track Player, called Mixtape on iOS. Sources include the [game manual’s radio credits](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/12120/manuals/GTASA_PC_MANUAL_FINAL.pdf#page=32) and [GTA Wiki’s station and track listings](https://gta.wiki/w/Radio_Stations_in_GTA_San_Andreas).
- [GTA Vice City](data/gta-vice-city.json) covers the original PlayStation 2 radio lineup, plus the custom station introduced on Windows. Track notes cover the early Flash FM cut, the eight tracks omitted from the 10th Anniversary Edition, and discrepancies between published Definitive Edition tracklists. Sources include the [game manual’s radio credits](https://media-rockstargames-com.akamaized.net/rockstargames-newsite/img/manuals/en_us/GTATrilogy_GTAVC_PS2_Manual_M01.pdf#page=11) and [GTA Wiki’s station and track listings](https://gta.wiki/w/Radio_Stations_in_GTA_Vice_City).
- [GTA III](data/gta-iii.json) covers the original PlayStation 2 radio lineup, the Chatterbox FM talk station, and the custom MP3 Player / CD Changer station from the Windows and Xbox ports. Track notes cover the Double Clef FM aria cut after the original PS2 release, the Lips 106 song heard only in a promo, a Spotify version mismatch on Rise FM, and game edits. Sources include [GTA Wiki’s station and track listings](https://gta.wiki/w/Radio_Stations_in_GTA_III) and [Rockstar’s official station playlists on Spotify](https://gtahouse.net/en/music/).

## Data model

| Collection | Represents |
| --- | --- |
| Games | Game titles and their playable modes |
| Stations | Game-scoped station IDs, styles, hosts, logo URLs, and sources |
| Releases | Launches, edition updates, and playlist rollouts with dates and sources |
| Playlists | A station's edition lineup or mix and the release that introduced it |
| Recordings | Song titles with their credited artists |
| Appearances | A recording in a particular playlist, with a position, Spotify URL, notes, and source |

The collections link by ID. For example, a recording can appear first on the Media Player and later on Radio Los Santos. Each appearance resolves to its playlist’s release date. Playlist positions follow the order in the source, which may differ from playback order. A null date marks an unconfirmed first appearance.

[src/catalog.ts](src/catalog.ts) exports the Zod schemas and their inferred TypeScript types. Parse a game’s JSON with `CatalogSchema.parse(data)` to obtain a typed catalog. Validation checks record shapes, referenced IDs, game and mode relationships, and playlist positions. Give each new game its own catalog file, game ID, and game-scoped station IDs. Recording IDs can match across games when the title and artist credit match exactly.

In GTA IV, playlist modes identify the release lineups that introduced the tracks. Actual playback depends on the platform and installed edition. Track notes identify documented licensing removals and station ident excerpts. Talk stations and the PC’s custom Independence FM station have station entries without fixed song lists. Track links include matches from [Rockstar’s official Spotify playlists](https://www.rockstargames.com/newswire/article/k49a58878o99ak/official-grand-theft-auto-radio-playlists-on-spotify-and-itunes.html).

## Development

Use Node.js 24 or newer and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm check
```

Update the GTA V source workbook, then run `pnpm import:workbook` to regenerate its catalog entries. The importer reconciles each station's track and Spotify counts and each release's track count with the workbook. It matches exact song titles and artist credits. Preserve remix and edit names in the source titles so those recordings get distinct IDs.

`pnpm validate` checks all game catalogs. Pass a path such as `pnpm validate data/gta-san-andreas.json` to check one file. `pnpm verify:import` checks that the workbook regenerates the committed GTA V data.
