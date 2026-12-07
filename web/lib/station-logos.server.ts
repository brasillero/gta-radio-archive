import "server-only";

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Station } from "../../src/catalog";
import manifest from "./station-logos.json";
import { isStationLogo, type StationLogo } from "./station-logo";

const entries: unknown = manifest.logos;

/**
 * The self-hosted logo for a station, or null when there is none to show: the station has no
 * logoUrl, the logo failed validation in fetch-logos.mjs, the manifest was made for a different
 * logoUrl (refresh with `pnpm fetch:logos`), or the file is missing from public/.
 */
export function stationLogo(station: Station): StationLogo | null {
  if (!station.logoUrl || typeof entries !== "object" || entries === null || !Object.hasOwn(entries, station.id)) return null;
  const entry: unknown = Object.getOwnPropertyDescriptor(entries, station.id)?.value;
  if (!isStationLogo(entry) || !("sourceUrl" in entry) || entry.sourceUrl !== station.logoUrl) return null;
  if (!existsSync(join(process.cwd(), "public", entry.src))) return null;
  return { src: entry.src, width: entry.width, height: entry.height, plate: entry.plate };
}
