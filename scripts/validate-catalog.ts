import { readFile } from "node:fs/promises";
import { z } from "zod";
import { CatalogSchema } from "../src/catalog.ts";

const path = process.argv[2] ?? new URL("../data/catalog.json", import.meta.url);
const validation = CatalogSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
if (!validation.success) {
  console.error(z.prettifyError(validation.error));
  process.exitCode = 1;
} else {
  const { games, stations, releases, playlists, recordings, appearances } = validation.data;
  console.log(
    [games.length + (games.length === 1 ? " game" : " games"), stations.length + " stations", releases.length + " releases",
      playlists.length + " playlists", recordings.length + " recordings",
      appearances.length + " appearances"].join(", "),
  );
}
