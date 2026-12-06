import type { Station } from "../../src/catalog";
import { stationCode } from "@/lib/station-code";

interface StationMarkProps {
  name: string;
  slug: string;
  kind: Station["kind"];
  musicStyle: string;
  size?: "sm" | "md" | "lg";
}

type PlateTone = "ink" | "cobalt" | "gold" | "paper";
type MusicPattern = "grooves" | "bars" | "waves" | "stripes" | "rings";

/** Deterministic FNV-1a hash so every station keeps one stable graphic identity everywhere. */
function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Badge colour says what kind of station it is: music stations are ink, talk stations cobalt,
 * stations that play your own music gold, and the media player a light plate.
 */
const KIND_TONES: Readonly<Record<Station["kind"], PlateTone>> = {
  music: "ink",
  talk: "cobalt",
  custom: "gold",
  "media-player": "paper",
};

function chooseMusicPattern(musicStyle: string, hash: number): MusicPattern {
  const s = musicStyle.toLowerCase();
  if (/electronic|house|techno|trance|electro|synth|drum and bass|dance/.test(s)) return "bars";
  if (/rock|metal|punk|grunge|hardcore/.test(s)) return "stripes";
  if (/jazz|classical|soul|ambient|chill|soft rock|opera|country/.test(s)) return "waves";
  if (/reggae|dub|dancehall|latin|reggaeton|mambo|salsa|mexican/.test(s)) return "rings";
  if (/hip-hop|rap|funk|disco|r&b|groove|pop/.test(s)) return "grooves";
  const fallbacks: readonly MusicPattern[] = ["grooves", "bars", "waves", "stripes", "rings"];
  return fallbacks[hash % fallbacks.length] ?? "grooves";
}

function renderMotif(kind: Station["kind"], pattern: MusicPattern) {
  if (kind === "talk") {
    return (
      <g opacity="0.28" stroke="currentColor" fill="none" strokeWidth="2.5" strokeLinecap="round">
        <rect x="40" y="8" width="11" height="17" rx="5.5" />
        <path d="M36 20a9.5 9.5 0 0 0 19 0" />
        <line x1="45.5" y1="29.5" x2="45.5" y2="36" />
        <path d="M29 14c-2.5 3.5-2.5 8 0 11.5" />
      </g>
    );
  }
  if (kind === "custom") {
    return (
      <g opacity="0.3" stroke="currentColor" fill="none" strokeWidth="2.4">
        <circle cx="24" cy="17" r="6.5" />
        <circle cx="24" cy="17" r="2" fill="currentColor" />
        <circle cx="46" cy="17" r="6.5" />
        <circle cx="46" cy="17" r="2" fill="currentColor" />
        <line x1="24" y1="23.5" x2="46" y2="23.5" />
      </g>
    );
  }
  if (kind === "media-player") {
    return (
      <g opacity="0.28" fill="currentColor">
        <circle cx="44" cy="17" r="10.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <polygon points="41,12 50,17 41,22" />
      </g>
    );
  }

  switch (pattern) {
    case "grooves":
      return (
        <g opacity="0.26" fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="52" cy="12" r="24" />
          <circle cx="52" cy="12" r="17" />
          <circle cx="52" cy="12" r="10" />
          <circle cx="52" cy="12" r="3" fill="currentColor" />
        </g>
      );
    case "bars":
      return (
        <g opacity="0.26" fill="currentColor">
          <rect x="10" y="15" width="5" height="13" rx="1" />
          <rect x="18" y="9" width="5" height="19" rx="1" />
          <rect x="26" y="18" width="5" height="10" rx="1" />
          <rect x="34" y="7" width="5" height="21" rx="1" />
          <rect x="42" y="13" width="5" height="15" rx="1" />
          <rect x="50" y="10" width="5" height="18" rx="1" />
        </g>
      );
    case "stripes":
      return (
        <g opacity="0.22" stroke="currentColor" strokeWidth="4.5">
          <line x1="24" y1="-4" x2="58" y2="30" />
          <line x1="36" y1="-4" x2="70" y2="30" />
          <line x1="12" y1="-4" x2="46" y2="30" />
        </g>
      );
    case "waves":
      return (
        <g opacity="0.28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M4 15 Q 18 5, 32 15 T 60 15" />
          <path d="M4 23 Q 18 13, 32 23 T 60 23" />
        </g>
      );
    case "rings":
      return (
        <g opacity="0.28" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M44 5 A 18 18 0 0 1 62 23" />
          <path d="M36 5 A 26 26 0 0 1 62 31" />
          <path d="M28 5 A 34 34 0 0 1 62 39" />
          <circle cx="52" cy="13" r="3.5" fill="currentColor" />
        </g>
      );
  }
}

/**
 * The station badge: colour by station kind, a motif for its kind or music style, and the code
 * from `stationCode` (the frequency when the name has one). Purely decorative (aria-hidden):
 * the visible station name always carries the accessible name.
 */
export function StationMark({ name, slug, kind, musicStyle, size = "md" }: StationMarkProps) {
  const pattern = chooseMusicPattern(musicStyle, hashString(slug));
  const { code, isFrequency } = stationCode(name);
  const isLong = code.length >= 4;

  return (
    <span className={`station-mark station-mark--${size} station-mark--${KIND_TONES[kind]}`} aria-hidden="true">
      <svg className="station-mark__art" viewBox="0 0 64 64" focusable="false">
        {renderMotif(kind, pattern)}
      </svg>
      {isFrequency ? <span className="station-mark__unit">FM</span> : null}
      <span className="station-mark__band">
        <span className={isLong ? "station-mark__code station-mark__code--tight" : "station-mark__code"}>{code}</span>
      </span>
    </span>
  );
}
