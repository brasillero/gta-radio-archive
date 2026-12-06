"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

interface Track {
  id: string;
  title: string;
  artist: string;
}

interface Channel {
  href: string;
  name: string;
  musicStyle: string;
  kind: string;
  code: string;
  isFrequency: boolean;
  tracks: Track[];
}

export interface TunerBand {
  id: string;
  name: string;
  shortName: string;
  href: string;
  year: number;
  defaultStation: number;
  stations: Channel[];
}

const HOLD_TIME = 210;
const TRACK_TIME = 6500;
const LEVELS = [27, 64, 41, 81, 54, 96, 53, 72, 45, 64, 32, 47, 26, 56, 40, 22];
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(callback: () => void) {
  const preference = matchMedia(REDUCED_MOTION);
  preference.addEventListener("change", callback);
  return () => preference.removeEventListener("change", callback);
}

function hasReducedMotion() {
  return matchMedia(REDUCED_MOTION).matches;
}

function targetId() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return "";
  }
}

// On a station page, advance through the rendered tracklists without sending a second full copy.
function tracksOnPage() {
  return Array.from(document.querySelectorAll<HTMLElement>(".track[data-title]"), (row): Track => ({
    id: row.id,
    title: row.dataset.title ?? "",
    artist: row.querySelector(".track__artist")?.textContent ?? "",
  }));
}

function presetAt<T>(presets: T[], index: number): T {
  const preset = presets[index];
  if (!preset) throw new Error(`Radio preset ${index} is missing`);
  return preset;
}

export function Tuner({
  bands,
  defaultBand,
  currentHref,
}: {
  bands: TunerBand[];
  defaultBand: number;
  currentHref?: string;
}) {
  const initialStation = presetAt(bands, defaultBand).defaultStation;
  const [bandIndex, setBandIndex] = useState(defaultBand);
  const [channelIndex, setChannelIndex] = useState(initialStation);
  const [lockedIndex, setLockedIndex] = useState(channelIndex);
  const [seeking, setSeeking] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [broadcasting, setBroadcasting] = useState(true);
  const [pageTracks, setPageTracks] = useState<Track[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const lockTimer = useRef<number | undefined>(undefined);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, hasReducedMotion, () => false);
  const band = presetAt(bands, bandIndex);
  const channel = presetAt(band.stations, lockedIndex);
  const candidate = presetAt(band.stations, channelIndex);
  const onStation = currentHref === channel.href;
  const tracks = onStation && pageTracks.length ? pageTracks : channel.tracks;
  const track = tracks[trackIndex];
  const playing = broadcasting && !seeking && Boolean(track);
  const needle = channelIndex / Math.max(1, band.stations.length - 1) * 100;
  const marks = [...new Set(Array.from({ length: 5 }, (_, i) => Math.round((band.stations.length - 1) * i / 4)))];

  useEffect(() => () => window.clearTimeout(lockTimer.current), []);

  useEffect(() => {
    if (!currentHref) return;
    const list = tracksOnPage();
    const cue = (target: string) => {
      const index = list.findIndex((item) => item.id === target || item.id.startsWith(target.replace(/^playlist-/, "track-") + "-"));
      if (index < 0) return;
      setBandIndex(defaultBand);
      setChannelIndex(initialStation);
      setLockedIndex(initialStation);
      setSeeking(false);
      setTrackIndex(index);
      window.clearTimeout(lockTimer.current);
    };
    const onHashChange = () => {
      const id = targetId();
      if (id.startsWith("track-") || id.startsWith("playlist-")) cue(id);
    };
    const onCueClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest(".track__cue");
      const row = button?.closest(".track");
      if (row) cue(row.id);
    };

    setPageTracks(list);
    onHashChange();
    document.addEventListener("click", onCueClick);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("click", onCueClick);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [currentHref, defaultBand, initialStation]);

  useEffect(() => {
    if (!playing || tracks.length < 2) return;
    const timer = window.setTimeout(() => setTrackIndex((index) => (index + 1) % tracks.length), TRACK_TIME);
    return () => window.clearTimeout(timer);
  }, [playing, track, tracks.length]);

  useEffect(() => {
    if (!onStation || seeking || !track) return;
    const row = document.getElementById(track.id);
    row?.setAttribute("data-on-air", playing ? "playing" : "paused");
    row?.querySelector(".track__cue")?.setAttribute("aria-current", "true");
    return () => {
      row?.removeAttribute("data-on-air");
      row?.querySelector(".track__cue")?.removeAttribute("aria-current");
    };
  }, [onStation, playing, seeking, track]);

  function tune(next: number, nextBand = bandIndex) {
    const selected = presetAt(bands, nextBand);
    const station = presetAt(selected.stations, next);
    window.clearTimeout(lockTimer.current);
    setBandIndex(nextBand);
    setChannelIndex(next);
    if (nextBand !== bandIndex) {
      setLockedIndex(next);
      setTrackIndex(0);
    }
    const lock = () => {
      setLockedIndex(next);
      setSeeking(false);
      setTrackIndex(0);
      setAnnouncement(`Tuned to ${station.name}, ${selected.name}`);
    };
    if (reducedMotion) {
      lock();
    } else {
      setSeeking(true);
      lockTimer.current = window.setTimeout(lock, HOLD_TIME);
    }
  }

  function step(direction: number) {
    const length = band.stations.length;
    tune((channelIndex + direction + length) % length);
  }

  const emptyTitle = channel.kind === "talk" ? "Talk radio" : channel.musicStyle;
  const emptyDetail = channel.kind === "custom" ? "Plays your own music" : "No documented setlist";
  const cueTitle = seeking ? "Tuning…" : track?.title ?? emptyTitle;
  const cueArtist = seeking ? candidate.name : track?.artist ?? emptyDetail;

  return (
    <div
      className="tuner"
      data-game={band.id}
      data-multi={bands.length > 1}
      data-seeking={seeking}
      data-playing={playing}
      aria-label="Radio tuner"
      role="region"
    >
      <div className="tuner__face">
        <div className="tuner__plate">
          {bands.length > 1 ? (
            <div className="tuner__presets js-only" role="group" aria-label="Game presets">
              {bands.map((preset, index) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => { if (index !== bandIndex) tune(preset.defaultStation, index); }}
                  aria-label={preset.name}
                  aria-pressed={index === bandIndex}
                >
                  <span aria-hidden="true">{preset.shortName}</span>
                </button>
              ))}
            </div>
          ) : <span className="tuner__band">{band.shortName} <span>/ {band.year}</span></span>}
          <span className="tuner__mode">Simulated radio</span>
        </div>

        <div className="tuner__glass">
          <div className="tuner__readout">
            <div className="tuner__identity">
              <span className="tuner__caption">{candidate.isFrequency ? "FM / MHz" : "Station"}</span>
              <span className="tuner__code">{candidate.code}</span>
              <span className="tuner__station" title={candidate.name}>{candidate.name}</span>
            </div>
            <div className="tuner__program">
              <span className="tuner__caption">
                {seeking ? "Acquiring signal" : track ? (broadcasting ? "Now playing" : "Paused") : "On this station"}
              </span>
              <span className="tuner__song" title={cueTitle}>{cueTitle}</span>
              <span className="tuner__artist" title={cueArtist}>{cueArtist}</span>
            </div>
            <div className="tuner__meter" aria-hidden="true">
              {LEVELS.map((level, index) => (
                <i key={index} style={{
                  transform: `scaleY(${level / 100})`,
                  animationDuration: `${(index % 7 + 4) * 121}ms`,
                  animationDelay: `-${index * 61}ms`,
                }} />
              ))}
            </div>
          </div>
          <div className="tuner__dial-label" aria-hidden="true">Station presets <span className="js-only">Drag to tune</span></div>
          <div className="tuner__dial">
            <div className="tuner__scale" aria-hidden="true">
              <div className="tuner__ticks" />
              <div className="tuner__needle" style={{ transform: `translateX(${needle}%)` }} />
              {marks.map((mark) => (
                <span key={mark} style={{ left: `${mark / Math.max(1, band.stations.length - 1) * 100}%` }}>
                  {String(mark + 1).padStart(2, "0")}
                </span>
              ))}
            </div>
            <input
              type="range"
              className="tuner__range js-only"
              aria-label={`Tune ${band.name} stations`}
              aria-valuetext={`${candidate.name}, station ${channelIndex + 1} of ${band.stations.length}`}
              min={0}
              max={band.stations.length - 1}
              value={channelIndex}
              onChange={(event) => tune(event.currentTarget.valueAsNumber)}
            />
          </div>
        </div>

        <div className="tuner__deck">
          <div className="tuner__transport js-only">
            <button type="button" aria-label="Previous station" onClick={() => step(-1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 5l-8 5 8 5z M4 5h2v10H4z" /></svg>
            </button>
            <button type="button" disabled={!track} aria-label={broadcasting ? "Pause simulated playback" : "Resume simulated playback"} onClick={() => setBroadcasting(!broadcasting)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d={broadcasting ? "M5 4h3v12H5z M12 4h3v12h-3z" : "M6 4l10 6-10 6z"} /></svg>
            </button>
            <button type="button" aria-label="Next station" onClick={() => step(1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5l8 5-8 5z M14 5h2v10h-2z" /></svg>
            </button>
          </div>
          <p className="tuner__signal" aria-hidden="true">
            <span>{seeking ? "Scanning" : "Signal locked"}</span>
            <span>{channelIndex + 1} / {band.stations.length}</span>
          </p>
          <div className="tuner__links">
            {bands.length > 1 ? <a href={band.href}>Browse {band.shortName.length > 3 ? band.shortName : `GTA ${band.shortName}`}</a> : null}
            {currentHref && onStation ? (
              track ? <a href={`#${track.id}`} className="tuner__open">Current track <span aria-hidden="true">↓</span></a> : null
            ) : (
              <a href={candidate.href} className="tuner__open">Open station</a>
            )}
          </div>
        </div>
        <span className="visually-hidden" role="status">{announcement}</span>
      </div>
    </div>
  );
}
