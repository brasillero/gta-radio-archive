import "server-only";

import { existsSync } from "node:fs";
import { join } from "node:path";
import manifest from "./game-art.json";
import { isGameArt, type GameArt } from "./game-art";

const entries: unknown = manifest.games;

/**
 * The self-hosted official background artwork for a game world, or null when the manifest entry
 * is missing, malformed, or either responsive file is absent from public/. Callers fall back to
 * the original SVG world diorama when null is returned.
 */
export function getGameArt(slug: string): GameArt | null {
  if (typeof entries !== "object" || entries === null || !Object.hasOwn(entries, slug)) return null;
  const entry: unknown = Object.getOwnPropertyDescriptor(entries, slug)?.value;
  if (!isGameArt(entry)) return null;
  if (!existsSync(join(process.cwd(), "public", entry.src))) return null;
  if (!existsSync(join(process.cwd(), "public", entry.src960))) return null;
  return {
    src: entry.src,
    src960: entry.src960,
    format: entry.format,
    format960: entry.format960,
    width: entry.width,
    height: entry.height,
    width960: entry.width960,
    height960: entry.height960,
    objectPosition: entry.objectPosition,
    alt: entry.alt,
  };
}
