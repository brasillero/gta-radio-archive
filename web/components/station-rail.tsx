"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";
import { LogoPlate } from "./station-logo";
import type { TunerBand } from "./tuner";

export function gameName(band: TunerBand) {
  return band.shortName.length > 3 ? band.shortName : `GTA ${band.shortName}`;
}

export function StationRail({ bands, band, selected, tune }: {
  bands: TunerBand[];
  band: TunerBand;
  selected: number;
  tune(index: number, nextBand?: number): void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    function checkEdges() {
      if (!row) return;
      setEdges({ start: row.scrollLeft < 2, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 });
    }
    const observer = new ResizeObserver(checkEdges);
    observer.observe(row);
    row.addEventListener("scroll", checkEdges);
    return () => {
      row.removeEventListener("scroll", checkEdges);
      observer.disconnect();
    };
  }, [band]);

  useEffect(() => {
    const row = rail.current;
    const item = row?.children[selected];
    if (!row || !item) return;
    const bounds = row.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) {
      row.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
    }
  }, [band, selected]);

  function page(direction: number) {
    const row = rail.current;
    if (!row) return;
    const gap = parseFloat(getComputedStyle(row).columnGap);
    row.scrollBy({ left: direction * (row.clientWidth + gap) });
  }

  return (
    <section className="stations shell js-only" aria-label="Radio stations">
      <div className="stations__head">
        <h2 className="section-title">Radio stations</h2>
        <div className="tuner__presets" role="group" aria-label="Game presets">
          {bands.map((preset, index) => (
            <button type="button" key={preset.id} data-world={preset.id}
              aria-label={preset.name} aria-pressed={preset === band}
              onClick={() => { if (preset !== band) tune(preset.defaultStation, index); }}>
              {gameName(preset)}
            </button>
          ))}
        </div>
        <div className="stations__actions">
          <Link href={band.href} title={`Browse all ${gameName(band)} stations`}>View all {band.stations.length}</Link>
          <button type="button" aria-label="Previous stations" disabled={edges.start} onClick={() => page(-1)}><Icon name="left" /></button>
          <button type="button" aria-label="More stations" disabled={edges.end} onClick={() => page(1)}><Icon name="right" /></button>
        </div>
      </div>
      <div ref={rail} className="station-rail" key={band.id} role="group" aria-label={`${gameName(band)} stations`}>
        {band.stations.map((station, index) => (
          <button key={station.href} type="button" aria-pressed={selected === index}
            aria-label={`Tune ${station.name}`} title={`${station.name} · ${station.musicStyle}`}
            onClick={() => { if (index !== selected) tune(index); }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const next = (index + (event.key === "ArrowLeft" ? -1 : 1) + band.stations.length) % band.stations.length;
              (rail.current?.children[next] as HTMLButtonElement)?.focus();
              tune(next);
            }}>
            {selected === index && <Icon name="levels" size={18} />}
            {station.logo ? <LogoPlate logo={station.logo} size="tuner" /> : <span className="station-code">{station.code}</span>}
            <strong>{station.name}</strong>
            <span className="station-rail__style">{station.musicStyle.split(",")[0]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
