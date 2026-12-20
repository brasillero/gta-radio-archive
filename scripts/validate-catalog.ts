import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { CatalogSchema, catalogWarnings } from "../src/catalog.ts";

const requestedPath = process.argv[2];
const catalogPaths = requestedPath ? [requestedPath] : [
  fileURLToPath(new URL("../data/catalog.json", import.meta.url)),
  fileURLToPath(new URL("../data/gta-iv.json", import.meta.url)),
  fileURLToPath(new URL("../data/gta-san-andreas.json", import.meta.url)),
  fileURLToPath(new URL("../data/gta-vice-city.json", import.meta.url)),
  fileURLToPath(new URL("../data/gta-iii.json", import.meta.url)),
  fileURLToPath(new URL("../data/gta-vi.json", import.meta.url)),
];

for (const path of catalogPaths) {
  const validation = CatalogSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
  if (!validation.success) {
    console.error(basename(path), z.prettifyError(validation.error));
    process.exitCode = 1;
    continue;
  }

  const { games, stations, releases, playlists, recordings, appearances } = validation.data;
  console.log(
    basename(path),
    [games.length + (games.length === 1 ? " game" : " games"), stations.length + " stations", releases.length + " releases",
      playlists.length + " playlists", recordings.length + " recordings",
      appearances.length + " appearances"].join(", "),
  );
  for (const warning of catalogWarnings(validation.data)) {
    console.warn(basename(path), "warning:", warning);
  }
}
