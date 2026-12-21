import type { Metadata } from "next";
import type { GameView } from "./catalog.server";

export const SITE_NAME = "GTA Radio Archive";
export const SITE_URL = "https://gta-fm.vercel.app/";
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

export function absoluteUrl(href: string) {
  return new URL(href, SITE_URL).href;
}

export function gameLabel(game: GameView) {
  return `GTA ${game.title.distinct}`;
}

export function cardFilename(href: string) {
  return (href === "/" ? "home" : href.slice(1, -1).replaceAll("/", "--")) + ".jpg";
}

export function pageMetadata(href: string, title: string, description: string): Metadata {
  const url = absoluteUrl(href);
  const image = absoluteUrl(`/social/${cardFilename(href)}`);
  const fullTitle = `${title} – ${SITE_NAME}`;
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url,
      title: fullTitle,
      description,
      images: [{ url: image, type: "image/jpeg", width: CARD_WIDTH, height: CARD_HEIGHT, alt: fullTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: image, alt: fullTitle }],
    },
  };
}
