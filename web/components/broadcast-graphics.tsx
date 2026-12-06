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

export interface DialLabel {
  value: number;
  text: string;
  /** Emphasised numerals (the lit year) are placed first and drawn in gold. */
  emphasis?: boolean;
}

export interface DialMark {
  value: number;
  /** Label under the mark; `short` is the fallback when the full labels do not fit. */
  label?: string;
  short?: string;
  lit?: boolean;
}

interface DialProps {
  min: number;
  max: number;
  labels: DialLabel[];
  /** Number of minor steps across the scale and how many make a major tick. */
  steps: number;
  major: number;
  marks: DialMark[];
  needle?: number;
  /** Text under the needle, such as "No station on this frequency". */
  needleLabel?: string;
  className?: string;
}

/*
 * Label layout. The dial is static HTML, so labels are placed at build time for four layers,
 * each sized for the narrowest screen it covers: phones (scale at least 288px wide at a 360px
 * viewport, 12px type), tablets (640px at 768px, 13–14px type), desktops (1,040px at 1200px) and
 * wide desktops (1,400px at 1600px). Widths are estimated a little above the measured advance of
 * Barlow Condensed Bold (about 0.43em per character, 0.48em per digit).
 * In each layer, numerals are placed emphasised first, then the ends, then left to right, and any
 * that would touch a placed one is dropped. Mark labels are placed one by one: a partly lit dial's
 * lit marks first, then the first and last marks, then the rest left to right. Each tries its full
 * text (phones go straight to the short text), then the short text, in its preferred position
 * (centred, or starting or ending at its mark near an end) or else any other of those, and takes the first placement that touches no placed label and does
 * not reach under any other mark, so every label sits clearly with its own dot. A mark with no
 * such placement keeps its dot without a label. Labels near an end start or end at their mark.
 */

type LayerName = "phone" | "tablet" | "desk" | "wide";

interface Layer {
  name: LayerName;
  width: number;
  pad: number;
  numeral: number;
  sub: number;
}

const LAYERS: Layer[] = [
  { name: "phone", width: 288, pad: 12, numeral: 12, sub: 12 },
  { name: "tablet", width: 640, pad: 22, numeral: 13, sub: 14 },
  { name: "desk", width: 1040, pad: 22, numeral: 13, sub: 14 },
  { name: "wide", width: 1400, pad: 22, numeral: 13, sub: 14 },
];

/** Estimated advance of Barlow Condensed Bold, in em: digits, and every other character. */
const DIGIT_ADVANCE = 0.5;
const ADVANCE = 0.45;

function textWidth(text: string, size: number): number {
  let em = 0;
  for (const character of text) em += /\d/.test(character) ? DIGIT_ADVANCE : ADVANCE;
  return em * size;
}
/** Minimum space between two labels, in pixels. */
const GAP = 6;
/** How far an end-anchored label reaches past its mark, in pixels. */
const OVERHANG = 6;

type Anchor = "start" | "center" | "end";

function dialAnchor(fraction: number): Anchor {
  if (fraction < 0.12) return "start";
  if (fraction > 0.88) return "end";
  return "center";
}

type Span = [number, number];

function span(fraction: number, text: string, size: number, layer: Layer, anchor: Anchor): Span {
  const width = textWidth(text, size);
  const x = fraction * layer.width;
  const left = anchor === "start" ? x - OVERHANG : anchor === "end" ? x + OVERHANG - width : x - width / 2;
  return [left, left + width];
}

function fits(candidate: Span, placed: Span[], layer: Layer): boolean {
  if (candidate[0] < -layer.pad || candidate[1] > layer.width + layer.pad) return false;
  return placed.every(([left, right]) => candidate[1] + GAP <= left || right + GAP <= candidate[0]);
}

/** Indexes of `items` that fit, trying them in `order`. */
function thin(spans: Span[], order: number[], layer: Layer): Set<number> {
  const placed: Span[] = [];
  const kept = new Set<number>();
  for (const index of order) {
    const candidate = spans[index];
    if (candidate && fits(candidate, placed, layer)) {
      placed.push(candidate);
      kept.add(index);
    }
  }
  return kept;
}

/** How far either side of a mark's centre no other mark's label may reach, in pixels. */
const MARK_CLEARANCE = 8;

/** A mark label's placement in one layer: "none", or its text and anchor ("short start"). */
type MarkPlacement = string;

function layoutNumerals(labels: DialLabel[], fraction: (value: number) => number, layer: Layer): Set<number> {
  const spans = labels.map((label) => span(fraction(label.value), label.text, layer.numeral, layer, "center"));
  const indexes = labels.map((_, index) => index);
  const ends = [0, labels.length - 1];
  const order = [
    ...indexes.filter((index) => labels[index]?.emphasis),
    ...ends.filter((index) => !labels[index]?.emphasis),
    ...indexes.filter((index) => !labels[index]?.emphasis && !ends.includes(index)),
  ];
  return thin(spans, order, layer);
}

function layoutMarks(marks: DialMark[], fraction: (value: number) => number, layer: Layer): MarkPlacement[] {
  const xs = marks.map((mark) => fraction(mark.value) * layer.width);
  const indexes = marks.map((_, index) => index);
  const partlyLit = marks.some((mark) => mark.lit) && marks.some((mark) => !mark.lit);
  const ranked = [
    ...(partlyLit ? indexes.filter((index) => marks[index]?.lit) : []),
    0,
    marks.length - 1,
    ...indexes,
  ];
  const order = [...new Set(ranked)].filter((index) => marks[index]?.label);
  const placed: Span[] = [];
  const result: MarkPlacement[] = marks.map(() => "none");
  for (const index of order) {
    const mark = marks[index];
    if (!mark?.label) continue;
    const at = fraction(mark.value);
    const texts = layer.name === "phone" ? (["short"] as const) : (["full", "short"] as const);
    const preferred = dialAnchor(at);
    const anchors = [...new Set<Anchor>([preferred, "center", "start", "end"])];
    search: for (const text of texts) {
      const words = text === "full" ? mark.label : (mark.short ?? mark.label);
      for (const anchor of anchors) {
        const candidate = span(at, words, layer.sub, layer, anchor);
        const coversOther = xs.some(
          (x, other) => other !== index && candidate[0] < x + MARK_CLEARANCE && x - MARK_CLEARANCE < candidate[1],
        );
        if (!coversOther && fits(candidate, placed, layer)) {
          placed.push(candidate);
          result[index] = `${text} ${anchor}`;
          break search;
        }
      }
    }
  }
  return result;
}

/**
 * The tuning window shared by inner-page banners: a recessed glass strip with numerals, ticks,
 * marks sitting on the baseline and an optional vermilion needle. It always restates facts the
 * page gives in text, so it is hidden from assistive technology.
 */
export function Dial({ min, max, labels, steps, major, marks, needle, needleLabel, className }: DialProps) {
  const range = Math.max(1e-9, max - min);
  const fraction = (value: number) => (Math.min(max, Math.max(min, value)) - min) / range;
  const at = (value: number) => `${fraction(value) * 100}%`;
  const numerals = Object.fromEntries(LAYERS.map((layer) => [layer.name, layoutNumerals(labels, fraction, layer)]));
  const markTexts = Object.fromEntries(LAYERS.map((layer) => [layer.name, layoutMarks(marks, fraction, layer)]));
  const hasSubRow = Boolean(needleLabel) || marks.some((mark) => mark.label);
  return (
    <div
      className={["dial", className ?? "", hasSubRow ? "" : "dial--plain"].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <div className="dial__scale">
        {labels.map((label, index) => (
          <span
            key={label.value}
            className={label.emphasis ? "dial__label dial__label--emphasis" : "dial__label"}
            data-phone={numerals.phone?.has(index) ? "show" : "none"}
            data-tablet={numerals.tablet?.has(index) ? "show" : "none"}
            data-desk={numerals.desk?.has(index) ? "show" : "none"}
            data-wide={numerals.wide?.has(index) ? "show" : "none"}
            style={{ left: at(label.value) }}
          >
            {label.text}
          </span>
        ))}
        <ScaleTicks count={steps} major={major} />
        {marks.map((mark) => (
          <span
            key={mark.value}
            className={mark.lit ? "dial__mark dial__mark--lit" : "dial__mark"}
            style={{ left: at(mark.value) }}
          />
        ))}
        {marks.map((mark, index) =>
          mark.label ? (
            <span
              key={mark.value}
              className={mark.lit ? "dial__mark-label dial__mark-label--lit" : "dial__mark-label"}
              data-phone={markTexts.phone?.[index] ?? "none"}
              data-tablet={markTexts.tablet?.[index] ?? "none"}
              data-desk={markTexts.desk?.[index] ?? "none"}
              data-wide={markTexts.wide?.[index] ?? "none"}
              style={{ left: at(mark.value) }}
            >
              <span className="dial__full">{mark.label}</span>
              <span className="dial__short">{mark.short ?? mark.label}</span>
            </span>
          ) : null,
        )}
        {needle === undefined ? null : <span className="dial__needle" style={{ left: at(needle) }} />}
        {needle !== undefined && needleLabel ? (
          <span className="dial__needle-label" style={{ left: at(needle) }}>
            {needleLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

const FM_LOW = 88;
const FM_HIGH = 108;
const FM_LABELS = [88, 92, 96, 100, 104, 108];

/**
 * A station's own frequency on the FM band. The band runs 88–108 MHz and stretches past 108 when
 * a station's name puts it higher (Jazz Nation Radio 108.5), so the needle is never clamped.
 */
export function FrequencyDial({ frequency }: { frequency: number }) {
  const max = Math.max(FM_HIGH, Math.ceil(frequency + 0.5));
  return (
    <Dial
      className="dial--band"
      min={FM_LOW}
      max={max}
      labels={FM_LABELS.map((value) => ({ value, text: String(value) }))}
      steps={(max - FM_LOW) * 2}
      major={8}
      marks={[{ value: frequency, label: `${frequency} MHz`, lit: true }]}
      needle={frequency}
    />
  );
}

/** The 404's dial: the five preset marks of the home bank, the needle parked between two of them. */
export function OffAirDial({ label = "No station on this frequency" }: { label?: string }) {
  return (
    <Dial
      className="dial--band dial--off-air"
      min={FM_LOW}
      max={FM_HIGH}
      labels={FM_LABELS.map((value) => ({ value, text: String(value) }))}
      steps={40}
      major={8}
      marks={[90, 94, 98, 102, 106].map((value) => ({ value }))}
      needle={100}
      needleLabel={label}
    />
  );
}

/** Every year from `first` to `last` as dial numerals, with the given years kept on narrow screens. */
export function yearLabels(first: number, last: number, emphasised: number[] = []): DialLabel[] {
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const value = first + index;
    return { value, text: String(value), emphasis: emphasised.includes(value) };
  });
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

/** A cassette outline for stations that play your own music, matching the talk wave's line style. */
export function TapeArt() {
  return (
    <svg className="banner-art" viewBox="0 0 360 130" aria-hidden="true" focusable="false">
      <g fill="none" strokeLinejoin="round">
        <rect x="70" y="10" width="220" height="110" rx="12" stroke="#6E9EE3" strokeWidth="2" opacity="0.55" />
        <rect x="92" y="28" width="176" height="56" rx="6" stroke="#7CA9EB" strokeWidth="1.6" opacity="0.5" />
        <circle cx="134" cy="56" r="17" stroke="#F3C76A" strokeWidth="2.5" opacity="0.8" />
        <circle cx="226" cy="56" r="17" stroke="#F3C76A" strokeWidth="2.5" opacity="0.8" />
        <path d="M151 56h58" stroke="#F3C76A" strokeWidth="2" opacity="0.6" />
        <path d="M110 120l14-22h112l14 22" stroke="#6E9EE3" strokeWidth="1.6" opacity="0.45" />
      </g>
      <g fill="#F3C76A" opacity="0.85">
        <circle cx="134" cy="56" r="4" />
        <circle cx="226" cy="56" r="4" />
      </g>
    </svg>
  );
}
