"use client";

import { useSyncExternalStore } from "react";

export const TUNE_STATION = "archive:tune-station";
export const TUNED_STATION = "archive:tuned-station";

function subscribe(update: () => void) {
  window.addEventListener(TUNED_STATION, update);
  return () => window.removeEventListener(TUNED_STATION, update);
}

function currentStation() {
  return document.querySelector<HTMLElement>(".tuner")?.dataset.station ?? null;
}

export function TunePreset({ href, name }: { href: string; name: string }) {
  const selected = useSyncExternalStore(subscribe, currentStation, () => null) === href;
  return (
    <button
      className="world-preset__tune js-only"
      type="button"
      aria-label={`Tune ${name}`}
      aria-pressed={selected}
      onClick={() => {
        window.dispatchEvent(new CustomEvent(TUNE_STATION, { detail: href }));
        const tuner = document.querySelector<HTMLElement>(".tuner");
        tuner?.scrollIntoView({ block: "nearest" });
        tuner?.focus({ preventScroll: true });
      }}
    >
      {selected ? "Tuned" : "Tune"}
    </button>
  );
}
