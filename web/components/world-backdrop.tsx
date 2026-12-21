"use client";

import Image from "next/image";
import { useState } from "react";
import type { GameArt } from "@/lib/game-art";
import type { WorldSlug } from "@/lib/worlds";
import { WorldSceneFallback, type WorldSceneVariant } from "./world-scenes-fallback";

interface WorldBackdropProps {
  art: GameArt;
  slug: WorldSlug;
  variant: WorldSceneVariant;
  eager: boolean;
  className?: string;
}

const SIZES: Readonly<Record<WorldSceneVariant, string>> = {
  hero: "100vw",
  station: "100vw",
  horizon: "100vw",
  card: "(min-width: 1101px) 30vw, (min-width: 651px) 50vw, 100vw",
};

/**
 * Full-bleed responsive official game artwork backdrop. Falls back to the original SVG diorama
 * only if the image fails to load at runtime.
 */
export function WorldBackdrop({ art, slug, variant, eager, className }: WorldBackdropProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <WorldSceneFallback world={slug} variant={variant} className={className} />;
  }

  const cls = [
    "world-scene",
    "world-scene--photo",
    `world-scene--${slug}`,
    `world-scene--${variant}`,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cls} aria-hidden="true">
      <picture className="world-scene__picture">
        <source
          srcSet={`${art.src960} ${art.width960}w, ${art.src} ${art.width}w`}
          sizes={SIZES[variant]}
        />
        <Image
          className="world-scene__img"
          src={art.src}
          alt=""
          width={art.width}
          height={art.height}
          unoptimized
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          draggable={false}
          style={{ objectPosition: art.objectPosition }}
          onError={() => setFailed(true)}
        />
      </picture>
    </div>
  );
}
