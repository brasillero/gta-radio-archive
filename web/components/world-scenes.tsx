import { getGameArt } from "@/lib/game-art.server";
import { isWorldSlug, type WorldSlug } from "@/lib/worlds";
import { WorldBackdrop } from "./world-backdrop";
import { WorldSceneFallback, type WorldSceneVariant } from "./world-scenes-fallback";

interface WorldSceneProps {
  world: string;
  variant?: WorldSceneVariant;
  /** Above-the-fold hero background: load eagerly with high priority; lazy elsewhere. */
  eager?: boolean;
  className?: string;
}

/**
 * Full-bleed background visual for a GTA game world. Uses each game's self-hosted official
 * landscape artwork from GTA Wiki, falling back to the original SVG diorama only if the
 * asset is absent or fails to load at runtime.
 */
export function WorldScene({ world, variant = "hero", eager = false, className }: WorldSceneProps) {
  const slug: WorldSlug = isWorldSlug(world) ? world : "gta-v";
  const art = getGameArt(slug);

  if (!art) {
    return <WorldSceneFallback world={slug} variant={variant} className={className} />;
  }

  return <WorldBackdrop art={art} slug={slug} variant={variant} eager={eager} className={className} />;
}
