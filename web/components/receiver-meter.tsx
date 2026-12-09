"use client";

import { useEffect, useRef } from "react";

/**
 * What drives the receiver's level meter:
 * - `live`: this tab's sound, through an AnalyserNode (the live visualizer);
 * - `track`: the active player's playback state (position and duration in seconds). The bars follow
 *   a pattern seeded by the track and stepped by the real playback position, so they stop on pause
 *   and jump with a seek;
 * - `standby`: nothing is playing, so the meter rests flat.
 */
export type MeterSource =
  | { kind: "standby" }
  | { kind: "live" }
  | { kind: "track"; seed: string; playing: boolean; position: number; duration: number };

interface Palette {
  low: string;
  high: string;
  peak: string;
  glow: string;
  forced: boolean;
}

const LOWEST_HZ = 40;
const HIGHEST_HZ = 16000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const FORCED_COLORS = "(forced-colors: active)";

/** Deterministic 32-bit hash (FNV-1a), the seed for a track's pattern. */
function hash(text: string) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** A small deterministic generator, so a track always gets the same pattern. */
function generator(seed: number) {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

interface TrackPattern {
  beat: number;
  waves: { rate: number; phase: number; weight: number }[][];
  tilt: number;
  sectionRate: number;
  sectionPhase: number;
}

function trackPattern(seed: string, bars: number): TrackPattern {
  const random = generator(hash(seed));
  return {
    beat: (84 + Math.floor(random() * 60)) / 60,
    tilt: 0.25 + random() * 0.3,
    sectionRate: 1 / (18 + random() * 24),
    sectionPhase: random() * Math.PI * 2,
    waves: Array.from({ length: bars }, () =>
      Array.from({ length: 3 }, () => ({ rate: 0.35 + random() * 2.6, phase: random() * Math.PI * 2, weight: 0.3 + random() * 0.7 })),
    ),
  };
}

/** Levels for one moment of a track: a pure function of the playback position in seconds. */
function patternLevels(pattern: TrackPattern, seconds: number, out: Float32Array) {
  const beats = seconds * pattern.beat;
  const kick = Math.exp(-7 * (beats - Math.floor(beats)));
  const hat = Math.exp(-11 * ((beats * 2) % 1));
  const section = 0.78 + 0.22 * Math.sin(seconds * pattern.sectionRate * Math.PI * 2 + pattern.sectionPhase);
  const count = out.length;
  for (let bar = 0; bar < count; bar += 1) {
    const x = count > 1 ? bar / (count - 1) : 0;
    let motion = 0;
    let weights = 0;
    for (const wave of pattern.waves[bar] ?? []) {
      motion += wave.weight * (0.5 + 0.5 * Math.sin(seconds * wave.rate * Math.PI * 2 + wave.phase));
      weights += wave.weight;
    }
    motion = weights ? motion / weights : 0;
    const body = (1 - pattern.tilt * x) * (0.32 + 0.38 * motion);
    const punch = (1 - x) ** 2 * 0.42 * kick + x ** 1.5 * 0.3 * hat;
    out[bar] = Math.min(1, Math.max(0, (body + punch) * section));
  }
}

/** Live levels: the analyser's spectrum split into bands spaced evenly on a log scale. */
function liveLevels(analyser: AnalyserNode, spectrum: Float32Array<ArrayBuffer>, out: Float32Array) {
  analyser.getFloatFrequencyData(spectrum);
  const binHz = analyser.context.sampleRate / analyser.fftSize;
  const range = analyser.maxDecibels - analyser.minDecibels;
  const count = out.length;
  for (let bar = 0; bar < count; bar += 1) {
    const from = LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ) ** (bar / count);
    const to = LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ) ** ((bar + 1) / count);
    const first = Math.max(1, Math.floor(from / binHz));
    const last = Math.min(spectrum.length - 1, Math.max(first, Math.ceil(to / binHz) - 1));
    let loudest = -Infinity;
    for (let bin = first; bin <= last; bin += 1) loudest = Math.max(loudest, spectrum[bin] ?? -Infinity);
    const level = (loudest - analyser.minDecibels) / range;
    out[bar] = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) ** 1.35 : 0;
  }
}

function readPalette(canvas: HTMLCanvasElement): Palette {
  const style = getComputedStyle(canvas);
  if (matchMedia(FORCED_COLORS).matches) {
    return { low: style.color, high: style.color, peak: style.color, glow: "transparent", forced: true };
  }
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const low = read("--meter-low", style.color);
  return { low, high: read("--meter-high", low), peak: read("--meter-peak", "#ffffff"), glow: read("--meter-glow", low), forced: false };
}

/**
 * The receiver's segmented LED meter, drawn on a canvas that fills a fixed CSS box (so it never
 * moves the layout) at the device's pixel ratio. Bars rise fast and fall smoothly, with peak caps
 * that hold and then drop, a glow in the world's display colour and a faint reflection. Drawing
 * stops while the meter is off screen, hidden or at rest; with reduced motion it updates once a
 * second without animating.
 */
export function ReceiverMeter({ source, analyser, world }: { source: MeterSource; analyser: AnalyserNode | null; world: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<{ source: MeterSource; analyser: AnalyserNode | null; at: number }>({ source: { kind: "standby" }, analyser: null, at: 0 });
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    const previous = input.current;
    const same =
      previous.analyser === analyser &&
      previous.source.kind === source.kind &&
      (source.kind !== "track" ||
        (previous.source.kind === "track" &&
          previous.source.seed === source.seed &&
          previous.source.playing === source.playing &&
          previous.source.position === source.position &&
          previous.source.duration === source.duration));
    // A re-render with the same report keeps the time it arrived, so the clock doesn't jump back.
    if (same) return;
    input.current = { source, analyser, at: performance.now() };
    wake.current();
  }, [source, analyser]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const surface: HTMLCanvasElement = element;
    const draw2d: CanvasRenderingContext2D = context;

    let palette = readPalette(surface);
    let width = 0;
    let height = 0;
    let ratio = 1;
    let mirror = 0;
    let bars = 0;
    let levels = new Float32Array(0);
    let targets = new Float32Array(0);
    let peaks = new Float32Array(0);
    let peakHold = new Float32Array(0);
    let peakSpeed = new Float32Array(0);
    let pattern: TrackPattern | null = null;
    let patternKey = "";
    let spectrum: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
    let frame = 0;
    let timer = 0;
    let last = 0;
    let visible = true;
    let reduced = matchMedia(REDUCED_MOTION).matches;

    function layout() {
      const box = surface.getBoundingClientRect();
      ratio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      width = box.width;
      height = box.height;
      // The layout may set the reflection's height (--meter-reflection) so the bars meet a line beside them.
      const set = parseFloat(getComputedStyle(surface).getPropertyValue("--meter-reflection"));
      mirror = Number.isFinite(set) ? Math.min(set, Math.round(height * 0.3)) : Math.min(32, Math.round(height * 0.2));
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      const count = width > 0 ? Math.min(56, Math.max(5, Math.round(width / (width > 120 ? 14 : 8.5)))) : 0;
      if (count !== bars) {
        bars = count;
        levels = new Float32Array(count);
        targets = new Float32Array(count);
        peaks = new Float32Array(count);
        peakHold = new Float32Array(count);
        peakSpeed = new Float32Array(count);
        patternKey = "";
      }
    }

    function readTargets(now: number) {
      const { source: current, analyser: node, at } = input.current;
      targets.fill(0);
      if (current.kind === "live" && node) {
        if (spectrum.length !== node.frequencyBinCount) spectrum = new Float32Array(new ArrayBuffer(node.frequencyBinCount * 4));
        liveLevels(node, spectrum, targets);
        return true;
      }
      if (current.kind === "track" && current.playing) {
        const key = `${current.seed}|${bars}`;
        if (key !== patternKey) {
          pattern = trackPattern(current.seed, bars);
          patternKey = key;
        }
        // Players report the position a few times a second; between reports the clock runs on.
        const elapsed = current.position + (now - at) / 1000;
        const position = current.duration > 0 ? Math.min(current.duration, elapsed) : elapsed;
        if (pattern) patternLevels(pattern, position, targets);
        return true;
      }
      return false;
    }

    function step(dt: number, active: boolean) {
      let moving = active;
      const attack = 1 - Math.exp(-dt / 0.04);
      for (let bar = 0; bar < bars; bar += 1) {
        const target = targets[bar] ?? 0;
        let level = levels[bar] ?? 0;
        level = target > level ? level + (target - level) * attack : Math.max(target, level - dt * 1.7);
        levels[bar] = level;
        let peak = peaks[bar] ?? 0;
        if (level >= peak) {
          peak = level;
          peakHold[bar] = 0.5;
          peakSpeed[bar] = 0;
        } else if ((peakHold[bar] ?? 0) > 0) {
          peakHold[bar] = (peakHold[bar] ?? 0) - dt;
        } else {
          const speed = (peakSpeed[bar] ?? 0) + dt * 1.3;
          peakSpeed[bar] = speed;
          peak = Math.max(level, peak - speed * dt);
        }
        peaks[bar] = peak;
        if (level > 0.002 || peak > 0.002) moving = true;
      }
      return moving;
    }

    function paint() {
      draw2d.setTransform(1, 0, 0, 1, 0, 0);
      draw2d.clearRect(0, 0, surface.width, surface.height);
      if (!bars || height <= 0) return;
      draw2d.setTransform(ratio, 0, 0, ratio, 0, 0);
      const small = height < 30;
      const reflect = !small && !palette.forced;
      // The reflection is a short strip under the ladder, so the bars stand near the foot of their area.
      const meterHeight = reflect ? height - mirror : height;
      const segment = small ? 2 : meterHeight > 64 ? 4 : 3;
      const gap = 1;
      const rows = Math.max(3, Math.floor((meterHeight + gap) / (segment + gap)));
      const top = meterHeight - rows * (segment + gap) + gap;
      const pitch = width / bars;
      const barWidth = Math.max(1.5, pitch * (small ? 0.62 : 0.7));
      const offset = (pitch - barWidth) / 2;
      const rowY = (row: number) => top + (rows - 1 - row) * (segment + gap);

      const gradient = draw2d.createLinearGradient(0, meterHeight, 0, top);
      gradient.addColorStop(0, palette.low);
      gradient.addColorStop(1, palette.high);

      // The unlit panel: every segment faintly visible, like a real LED ladder.
      draw2d.globalAlpha = palette.forced ? 0.25 : 0.13;
      draw2d.fillStyle = palette.low;
      for (let bar = 0; bar < bars; bar += 1) {
        for (let row = 0; row < rows; row += 1) draw2d.fillRect(bar * pitch + offset, rowY(row), barWidth, segment);
      }

      draw2d.globalAlpha = 1;
      draw2d.fillStyle = gradient;
      draw2d.shadowColor = palette.glow;
      draw2d.shadowBlur = small || palette.forced ? 0 : 8;
      for (let bar = 0; bar < bars; bar += 1) {
        // The bottom segment stays lit at rest: the receiver is on, just quiet.
        const lit = Math.max(1, Math.round((levels[bar] ?? 0) * rows));
        for (let row = 0; row < Math.min(rows, lit); row += 1) {
          draw2d.globalAlpha = lit === 1 && (levels[bar] ?? 0) < 0.5 / rows ? 0.45 : 1;
          draw2d.fillRect(bar * pitch + offset, rowY(row), barWidth, segment);
        }
      }
      draw2d.globalAlpha = 1;
      draw2d.fillStyle = palette.peak;
      for (let bar = 0; bar < bars; bar += 1) {
        const peak = peaks[bar] ?? 0;
        const row = Math.round(peak * rows) - 1;
        if (peak > 1.5 / rows && row >= 1) draw2d.fillRect(bar * pitch + offset, rowY(Math.min(rows - 1, row)), barWidth, segment);
      }
      draw2d.shadowBlur = 0;

      if (reflect) {
        // A soft reflection on the glass below the ladder, fading out.
        draw2d.save();
        draw2d.setTransform(1, 0, 0, 1, 0, 0);
        draw2d.globalAlpha = 0.45;
        draw2d.translate(0, Math.round(meterHeight * ratio) * 2);
        draw2d.scale(1, -1);
        draw2d.drawImage(surface, 0, 0, surface.width, Math.round(meterHeight * ratio), 0, 0, surface.width, Math.round(meterHeight * ratio));
        draw2d.restore();
        draw2d.globalCompositeOperation = "destination-out";
        const fade = draw2d.createLinearGradient(0, meterHeight, 0, height);
        fade.addColorStop(0, "rgb(0 0 0 / 0.1)");
        fade.addColorStop(1, "rgb(0 0 0)");
        draw2d.fillStyle = fade;
        draw2d.fillRect(0, meterHeight, width, height - meterHeight);
        draw2d.globalCompositeOperation = "source-over";
      }
    }

    function tick(now: number) {
      frame = 0;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const active = readTargets(now);
      const moving = step(dt, active);
      paint();
      // At rest (nothing playing and every bar settled) the loop sleeps until the source changes.
      if (moving && visible && !reduced) frame = requestAnimationFrame(tick);
      else last = 0;
    }

    function slowTick() {
      // Reduced motion: a plain level readout, refreshed once a second, with no falling caps.
      readTargets(performance.now());
      levels.set(targets);
      peaks.fill(0);
      paint();
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = 0;
      window.clearInterval(timer);
      timer = 0;
      if (!visible) return;
      if (reduced) {
        slowTick();
        if (input.current.source.kind !== "standby") timer = window.setInterval(slowTick, 1000);
      } else {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    }
    wake.current = () => {
      if (!frame || reduced) schedule();
    };

    const resize = new ResizeObserver(() => {
      layout();
      schedule();
    });
    resize.observe(surface);
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting) && document.visibilityState === "visible";
      schedule();
    });
    onScreen.observe(surface);
    const onVisibility = () => {
      visible = document.visibilityState === "visible";
      schedule();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const motion = matchMedia(REDUCED_MOTION);
    const onMotion = () => {
      reduced = motion.matches;
      schedule();
    };
    motion.addEventListener("change", onMotion);
    const forced = matchMedia(FORCED_COLORS);
    const onForced = () => {
      palette = readPalette(surface);
      schedule();
    };
    forced.addEventListener("change", onForced);

    layout();
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      wake.current = () => {};
      resize.disconnect();
      onScreen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motion.removeEventListener("change", onMotion);
      forced.removeEventListener("change", onForced);
    };
    // The palette follows the world; a new world restarts the loop with its colours.
  }, [world]);

  return (
    <canvas
      ref={canvas}
      className="tuner__meter"
      aria-hidden="true"
      data-source={source.kind}
      data-playing={source.kind === "track" ? source.playing : undefined}
    />
  );
}
