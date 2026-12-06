import type { Station } from "../../src/catalog";

/** Small geometric radio-tuner emblem paired with the wordmark. */
export function BrandEmblem() {
  return (
    <svg className="brand-emblem" viewBox="0 0 36 28" width="30" height="24" aria-hidden="true" focusable="false">
      <rect x="1" y="2" width="34" height="24" rx="4" fill="#0E1D2F" stroke="#F3C76A" strokeWidth="2" />
      <rect x="5" y="6" width="26" height="5" rx="1" fill="#194CA3" />
      <line x1="17" y1="5" x2="17" y2="12" stroke="#D1412A" strokeWidth="2" />
      <rect x="5" y="14" width="6" height="7" rx="1" fill="#F3C76A" />
      <rect x="13" y="14" width="6" height="7" rx="1" fill="#F3C76A" />
      <rect x="21" y="14" width="10" height="7" rx="1" fill="#25405F" />
    </svg>
  );
}

// The home skyline: an original city at dusk, generated once at build time from a fixed seed so
// it never changes between builds. Two layers of blocks and a scattering of lit windows.

const SKYLINE_WIDTH = 1920;
const SKYLINE_HEIGHT = 150;

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function buildSkyline(): { far: string; near: string; windows: string } {
  const next = seeded(1986);
  const between = (low: number, high: number) => low + next() * (high - low);

  let far = "";
  for (let x = -10; x < SKYLINE_WIDTH; ) {
    const width = Math.round(between(26, 70));
    const tall = next() < 0.12;
    const height = Math.round(tall ? between(80, 118) : between(28, 72));
    far += `M${x} ${SKYLINE_HEIGHT}V${SKYLINE_HEIGHT - height}h${width}V${SKYLINE_HEIGHT}z`;
    x += width + Math.round(between(-6, 4));
  }

  let near = "";
  let windows = "";
  for (let x = -10; x < SKYLINE_WIDTH; ) {
    const width = Math.round(between(22, 84));
    const tower = next() < 0.1;
    const height = Math.round(tower ? between(70, 104) : between(14, 58));
    const top = SKYLINE_HEIGHT - height;
    near += `M${x} ${SKYLINE_HEIGHT}V${top}h${width}V${SKYLINE_HEIGHT}z`;
    if (tower) {
      // A rooftop mast on the taller blocks.
      const mast = x + Math.round(width / 2);
      near += `M${mast - 1} ${top}v-${Math.round(between(10, 22))}h2V${top}z`;
    }
    if (height > 26) {
      for (let wy = top + 6; wy < SKYLINE_HEIGHT - 8; wy += 9) {
        for (let wx = x + 5; wx < x + width - 6; wx += 8) {
          if (next() < 0.11) windows += `M${wx} ${wy}h3v4h-3z`;
        }
      }
    }
    x += width + Math.round(between(0, 10));
  }
  return { far, near, windows };
}

const skyline = buildSkyline();

export function Skyline() {
  return (
    <svg
      className="skyline"
      viewBox={`0 0 ${SKYLINE_WIDTH} ${SKYLINE_HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <path className="skyline__far" d={skyline.far} />
      <path className="skyline__near" d={skyline.near} />
      <path className="skyline__windows" d={skyline.windows} />
    </svg>
  );
}

/** Crisp frequency ruler strip framing inner page banners. */
export function FrequencyRule() {
  const count = 48;
  return (
    <svg className="frequency-rule" viewBox="0 0 960 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {Array.from({ length: count + 1 }, (_, i) => {
        const x = (i / count) * 960;
        const tall = i % 6 === 0;
        const med = i % 3 === 0 && !tall;
        return (
          <line
            key={i}
            x1={x}
            y1={tall ? 0 : med ? 4 : 7}
            x2={x}
            y2="12"
            stroke={tall ? "#F3C76A" : "#6F99CE"}
            strokeWidth={tall ? 2 : 1}
            opacity={tall ? 0.9 : 0.45}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

/** Tick marks for a horizontal scale: `count` steps, every `major`th one tall. */
function ScaleTicks({ count, major }: { count: number; major: number }) {
  return (
    <svg className="scale-ticks" viewBox="0 0 1000 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <line x1="0" y1="15" x2="1000" y2="15" stroke="#4E6E91" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {Array.from({ length: count + 1 }, (_, i) => {
        const x = (i / count) * 1000;
        const tall = i % major === 0;
        return (
          <line
            key={i}
            x1={x}
            y1={tall ? 2 : 9}
            x2={x}
            y2="15"
            stroke={tall ? "#8EB1D9" : "#4E6E91"}
            strokeWidth={tall ? 1.5 : 1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

const FM_LOW = 88;
const FM_HIGH = 108;

/**
 * The station's own frequency on an 88–108 MHz scale, for stations whose name carries one.
 * The needle position is the real frequency; frequencies past the band sit at its end.
 */
export function StationTuning({ frequency }: { frequency: number }) {
  const position = Math.min(100, Math.max(0, ((frequency - FM_LOW) / (FM_HIGH - FM_LOW)) * 100));
  return (
    <div className="station-tuning" aria-hidden="true">
      <div className="station-tuning__labels">
        {[88, 92, 96, 100, 104, 108].map((label) => (
          <span key={label} style={{ left: `${((label - FM_LOW) / (FM_HIGH - FM_LOW)) * 100}%` }}>
            {label}
          </span>
        ))}
      </div>
      <ScaleTicks count={40} major={8} />
      <span className="station-tuning__needle" style={{ left: `${position}%` }} />
    </div>
  );
}

interface YearMark {
  year: number;
  label: string;
}

/**
 * The game's launch year on a scale running from the first game's year to the last one's,
 * with every game in the archive marked and this one lit. Decorative; the page states the year
 * in text for assistive technology.
 */
export function YearScale({ marks, current }: { marks: YearMark[]; current: number }) {
  const first = marks[0]?.year ?? current;
  const last = marks.at(-1)?.year ?? current;
  const span = Math.max(1, last - first);
  const at = (year: number) => `${((year - first) / span) * 100}%`;
  return (
    <div className="year-scale" aria-hidden="true">
      <span className="year-scale__year">{current}</span>
      <div className="year-scale__track">
        <ScaleTicks count={span} major={span} />
        {marks.map((mark) => (
          <span
            key={mark.year}
            className={mark.year === current ? "year-scale__mark year-scale__mark--current" : "year-scale__mark"}
            style={{ left: at(mark.year) }}
          >
            <span className="year-scale__label">{mark.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** The talk-radio wave for talk station banners: two voices trading lines around a microphone. */
export function TalkWaveArt() {
  return (
    <svg className="banner-art" viewBox="0 0 360 130" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#6E9EE3" strokeWidth="1.5" opacity="0.35">
        <circle cx="290" cy="65" r="24" />
        <circle cx="290" cy="65" r="44" />
        <circle cx="290" cy="65" r="64" />
        <circle cx="290" cy="65" r="84" />
      </g>
      <path d="M16 65 Q 52 24, 88 65 T 160 65 T 232 65" fill="none" stroke="#F3C76A" strokeWidth="2.5" opacity="0.7" />
      <path d="M16 65 Q 52 106, 88 65 T 160 65 T 232 65" fill="none" stroke="#7CA9EB" strokeWidth="1.8" opacity="0.5" />
      <circle cx="290" cy="65" r="9" fill="#F3C76A" />
      <circle cx="290" cy="65" r="3.5" fill="#172B42" />
    </svg>
  );
}

/**
 * Illustration for stations that have no tracklist: a tape for stations that play your own
 * music, a studio microphone for talk.
 */
export function BroadcastNoticeGraphic({ kind }: { kind: Station["kind"] }) {
  if (kind === "custom") {
    return (
      <svg className="notice-graphic" viewBox="0 0 120 76" width="120" height="76" aria-hidden="true" focusable="false">
        <rect x="4" y="8" width="112" height="60" rx="8" fill="#172B42" />
        <rect x="14" y="16" width="92" height="36" rx="4" fill="#EAF2FA" />
        <circle cx="40" cy="34" r="11" fill="#194CA3" />
        <circle cx="40" cy="34" r="4" fill="#F3C76A" />
        <circle cx="80" cy="34" r="11" fill="#194CA3" />
        <circle cx="80" cy="34" r="4" fill="#F3C76A" />
        <rect x="48" y="30" width="24" height="8" rx="2" fill="#172B42" />
        <rect x="34" y="56" width="52" height="6" rx="2" fill="#F3C76A" />
      </svg>
    );
  }
  return (
    <svg className="notice-graphic" viewBox="0 0 120 76" width="120" height="76" aria-hidden="true" focusable="false">
      <rect x="4" y="8" width="112" height="60" rx="8" fill="#172B42" />
      <g stroke="#F3C76A" strokeWidth="2.5" fill="none" strokeLinecap="round">
        <path d="M32 28c-4 6-4 14 0 20" />
        <path d="M23 22c-6 10-6 22 0 32" opacity="0.6" />
        <path d="M88 28c4 6 4 14 0 20" />
        <path d="M97 22c6 10 6 22 0 32" opacity="0.6" />
      </g>
      <rect x="51" y="18" width="18" height="26" rx="9" fill="#F3C76A" />
      <line x1="55" y1="26" x2="65" y2="26" stroke="#172B42" strokeWidth="2" />
      <line x1="55" y1="32" x2="65" y2="32" stroke="#172B42" strokeWidth="2" />
      <path d="M44 37a16 16 0 0 0 32 0" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="60" y1="53" x2="60" y2="61" stroke="#FFFFFF" strokeWidth="2.5" />
      <line x1="50" y1="61" x2="70" y2="61" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
