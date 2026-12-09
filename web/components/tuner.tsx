"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, ViewTransition, type CSSProperties } from "react";
import type { RadioSetlists, RadioTrack, TrackMedia, YouTubeTrackKind } from "@/lib/radio";
import type { StationLogo } from "@/lib/station-logo";
import { getWorld } from "@/lib/worlds";
import { FRAGMENT_JUMP } from "./fragment-links";
import { useLiveAudio, type LiveEnd } from "./live-audio";
import { MEDIA_PROVIDERS, mediaKey, trackMediaRef } from "./media";
import { noProviderTracks, useMediaSession, type SessionStation } from "./media/media-session";
import { recallPause, recallRadio, rememberRadio } from "./radio-memory";
import { ReceiverMeter, type MeterSource } from "./receiver-meter";
import { LogoPlate } from "./station-logo";
import { TUNED_STATION, TUNE_STATION } from "./tune-preset";

interface Channel {
  href: string;
  name: string;
  logo: StationLogo | null;
  musicStyle: string;
  kind: string;
  code: string;
  isFrequency: boolean;
  tracks: RadioTrack[];
}

export interface TunerBand {
  id: string;
  name: string;
  shortName: string;
  href: string;
  defaultStation: number;
  stations: Channel[];
}

const TRACK_TIME = 6500;
const SCAN_TIME = 220;
const BAND_SCAN_TIME = 340;
const LIVE_NOTE = "Shares this tab’s sound with the page only to draw the meter. Nothing is recorded, stored or sent.";
// The switch's own state and tooltip explain the live visualizer; only a failed start says why.
const LIVE_ENDINGS: Readonly<Record<LiveEnd, string>> = {
  stopped: "",
  denied: "Live visualizer not started: the tab wasn’t shared.",
  "no-audio": "No tab audio was shared. Tick “Also share tab audio” to use the live visualizer.",
  ended: "",
  hidden: "",
  failed: "The live visualizer couldn’t read the tab’s sound.",
};
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const EMPTY_TRACKS: RadioTrack[] = [];
const setlistRequests = new Map<string, Promise<RadioSetlists>>();

function requestSetlists(href: string) {
  const cached = setlistRequests.get(href);
  if (cached) return cached;
  const request: Promise<RadioSetlists> = fetch(href + "radio.json").then((response) => {
    if (!response.ok) throw new Error("Setlists did not load");
    return response.json();
  }).catch((error: unknown) => {
    setlistRequests.delete(href);
    throw error;
  });
  setlistRequests.set(href, request);
  return request;
}

function fragmentId() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return "";
  }
}

function parsePositiveInt(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseYouTubeKind(value: string | undefined): YouTubeTrackKind | undefined {
  return value === "art-track" || value === "official-video" || value === "other" ? value : undefined;
}

function tracksOnPage() {
  return Array.from(document.querySelectorAll<HTMLElement>(".track[data-title]"), (row): RadioTrack => {
    const media: TrackMedia = {};
    if (row.dataset.sp) media.spotify = { id: row.dataset.sp };
    if (row.dataset.yt) {
      const kind = parseYouTubeKind(row.dataset.ytKind);
      const start = parsePositiveInt(row.dataset.ytStart);
      const end = parsePositiveInt(row.dataset.ytEnd);
      media.youtube = {
        id: row.dataset.yt,
        ...(kind ? { kind } : {}),
        ...(start !== undefined ? { start } : {}),
        ...(end !== undefined ? { end } : {}),
      };
    }
    return {
      id: row.id,
      title: row.dataset.title ?? "",
      artist: row.querySelector(".track__artist")?.textContent ?? "",
      media,
    };
  });
}

function presetAt<T>(presets: T[], index: number): T {
  const preset = presets[index];
  if (!preset) throw new Error(`Radio preset ${index} is missing`);
  return preset;
}

function wrap(index: number, length: number) {
  return (index + length) % length;
}

function stationInfo(band: TunerBand, station: Channel, tracks: RadioTrack[]): SessionStation {
  return {
    bandId: band.id,
    stationHref: station.href,
    stationName: station.name,
    stationMark: station,
    tracks,
  };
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
  const media = useMediaSession();
  const initialBand = presetAt(bands, defaultBand);
  const [bandIndex, setBandIndex] = useState(defaultBand);
  const [channelIndex, setChannelIndex] = useState(initialBand.defaultStation);
  const [lockedIndex, setLockedIndex] = useState(initialBand.defaultStation);
  const [seeking, setSeeking] = useState(false);
  const [switched, setSwitched] = useState(false);
  // Where the tuning static's cycle starts, picked afresh for every tune.
  const [staticShift, setStaticShift] = useState(0);
  const [cueId, setCueId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [restored, setRestored] = useState(false);
  const [pageTracks, setPageTracks] = useState<RadioTrack[]>(EMPTY_TRACKS);
  const [setlists, setSetlists] = useState<RadioSetlists>({});
  const [announcement, setAnnouncement] = useState("");
  const [localMessage, setLocalMessage] = useState("");
  const provider = media.provider;
  const lockTimer = useRef<number | undefined>(undefined);
  const scan = useRef(0);
  const songText = useRef<HTMLSpanElement>(null);
  const songRun = useRef<HTMLSpanElement>(null);
  // A title wider than its line scrolls by as a marquee (seconds for one pass), instead of wrapping.
  const [marquee, setMarquee] = useState(0);
  const artistText = useRef<HTMLSpanElement>(null);
  const messageTimer = useRef<number | undefined>(undefined);
  const initialMediaRef = useRef(media);

  const band = presetAt(bands, bandIndex);
  const channel = presetAt(band.stations, lockedIndex);
  const candidate = presetAt(band.stations, channelIndex);
  const multi = bands.length > 1;
  const onStation = currentHref === channel.href;
  const tracks = (onStation && pageTracks.length ? pageTracks : setlists[channel.href]) ?? channel.tracks;

  const sessionActiveOnChannel = media.session?.stationHref === channel.href;
  const foreignSession = !sessionActiveOnChannel && media.hasProvider && !media.streamBlocked ? media.session : null;
  const sessionTracks = sessionActiveOnChannel ? media.session?.tracks : undefined;
  const playbackTracks = foreignSession?.tracks ?? (sessionTracks && sessionTracks.length > tracks.length ? sessionTracks : tracks);
  const effectiveCueId = (sessionActiveOnChannel || foreignSession ? media.session?.trackKey : null) || cueId;
  const selectedTrack = playbackTracks.find((item) => item.id === effectiveCueId) ?? playbackTracks[0];
  function tellLocal(text: string) {
    window.clearTimeout(messageTimer.current);
    setLocalMessage(text);
    messageTimer.current = window.setTimeout(() => setLocalMessage(""), 4300);
  }

  const liveNoteId = useId();
  const live = useLiveAudio((reason) => { if (LIVE_ENDINGS[reason]) tellLocal(LIVE_ENDINGS[reason]); });

  const selectedRef = trackMediaRef(selectedTrack, provider.id);
  const providerMode = Boolean((sessionActiveOnChannel || foreignSession) && media.hasProvider && !media.streamBlocked && selectedRef);
  const snapshot = providerMode && media.snapshot?.trackKey === selectedTrack?.id ? media.snapshot : null;
  const effectivePaused = sessionActiveOnChannel || foreignSession ? media.paused : paused;
  const confirmedPlaying = snapshot?.playing;
  const confirmedId = snapshot?.trackKey;
  const track = selectedTrack;
  const trackRef = trackMediaRef(track, provider.id);
  const connecting = providerMode && (!snapshot || snapshot.buffering);
  const playing = !seeking && Boolean(track) && (providerMode ? Boolean(snapshot?.playing && !snapshot.buffering) : !effectivePaused);
  const meterSource: MeterSource = live.status === "live"
    ? { kind: "live" }
    : snapshot && trackRef
      ? { kind: "track", seed: mediaKey(provider.id, trackRef.id), playing, position: snapshot.position, duration: snapshot.duration }
      : { kind: "standby" };
  const lastPreset = Math.max(1, band.stations.length - 1);
  const needle = channelIndex / lastPreset;
  const count = band.stations.length;
  const density = count <= 12 ? "s" : count <= 19 ? "m" : count <= 23 ? "l" : "xl";
  const world = getWorld(band.id);

  useEffect(() => {
    // Read the rendered setlist, active shared session, and history entry after the initial commit.
    const restoreFrame = window.requestAnimationFrame(() => {
      const initialMedia = initialMediaRef.current;
      const activeSession = initialMedia.session;
      const list = currentHref ? tracksOnPage() : EMPTY_TRACKS;
      const fragment = currentHref ? fragmentId() : "";
      const linkedIndex = !history.state?.archiveRadio
        ? list.findIndex((item) => item.id === fragment || (fragment.startsWith("playlist-") && item.id.startsWith(fragment.replace(/^playlist-/, "track-") + "-")))
        : -1;
      if (currentHref) setPageTracks(list);
      if (linkedIndex >= 0) {
        const targetStation = presetAt(initialBand.stations, initialBand.defaultStation);
        const selected = activeSession
          ? initialMedia.selectInSession(stationInfo(initialBand, targetStation, list), linkedIndex, 1, !initialMedia.paused)
          : list[linkedIndex];
        setCueId(selected?.id ?? null);
        setPaused(activeSession ? initialMedia.paused : recallPause());
        setRestored(true);
        return;
      }
      let restoredFromSession = false;
      if (activeSession) {
        const sessionBand = bands.findIndex((item) => item.id === activeSession.bandId);
        const sessionStation = sessionBand >= 0
          ? bands[sessionBand]?.stations.findIndex((item) => item.href === activeSession.stationHref) ?? -1
          : -1;
        if (sessionBand >= 0 && sessionStation >= 0) {
          setBandIndex(sessionBand);
          setChannelIndex(sessionStation);
          setLockedIndex(sessionStation);
          setCueId(activeSession.trackKey || null);
          restoredFromSession = true;
        }
      }
      if (!restoredFromSession) {
        const memory = recallRadio(initialBand.id, multi, currentHref);
        const storedBand = bands.findIndex((item) => item.id === memory?.band);
        const restoredBand = bands[storedBand];
        const storedStation = restoredBand?.stations.findIndex((item) => item.href === memory?.station) ?? -1;
        if (storedBand >= 0 && storedStation >= 0) {
          setBandIndex(storedBand);
          setChannelIndex(storedStation);
          setLockedIndex(storedStation);
          setCueId(memory?.track ?? null);
        }
        setPaused(memory?.paused ?? recallPause());
      }
      setRestored(true);
    });
    const restorePause = (event: PageTransitionEvent) => {
      if (event.persisted) setPaused(recallPause());
    };
    window.addEventListener("pageshow", restorePause);
    return () => {
      window.removeEventListener("pageshow", restorePause);
      window.cancelAnimationFrame(restoreFrame);
      window.clearTimeout(lockTimer.current);
      window.clearTimeout(messageTimer.current);
    };
  }, [bands, currentHref, initialBand, multi]);

  // Chrome's "sharing this tab" bar shortens the viewport; pin the home hero meanwhile.
  useEffect(() => {
    if (live.status !== "live" && live.status !== "starting") return;
    const root = document.documentElement;
    root.style.setProperty("--hero-pinned", `${window.innerHeight}px`);
    return () => { root.style.removeProperty("--hero-pinned"); };
  }, [live.status]);

  useEffect(() => {
    let canceled = false;
    void requestSetlists(band.href).then((lists) => {
      if (!canceled) setSetlists((previous) => ({ ...previous, ...lists }));
    }).catch(() => {
      // The in-page setlist and the initial presets remain available.
    });
    return () => { canceled = true; };
  }, [band.href]);

  // Keep the shared playback session updated once full setlist tracks load.
  const { syncStationTracks } = media;
  useEffect(() => {
    if (sessionActiveOnChannel && tracks.length) {
      syncStationTracks(channel.href, tracks);
    }
  }, [sessionActiveOnChannel, channel.href, tracks, syncStationTracks]);

  useEffect(() => {
    if (!restored || seeking || foreignSession) return;
    rememberRadio({
      band: band.id,
      station: channel.href,
      // A remembered track may be outside the initial set; retain it while the full set loads.
      track: effectiveCueId ?? track?.id ?? null,
      paused: confirmedPlaying === undefined ? effectivePaused : !confirmedPlaying,
    }, multi);
  }, [restored, band.id, channel.href, effectiveCueId, seeking, track?.id, effectivePaused, confirmedPlaying, multi, foreignSession]);

  useEffect(() => {
    if (seeking) return;
    window.dispatchEvent(new CustomEvent(TUNED_STATION, { detail: channel.href }));
  }, [channel.href, seeking]);

  const { cueWithoutPlayback } = media;
  useEffect(() => {
    if (!restored || !playing || providerMode || tracks.length < 2) return;
    const timer = window.setTimeout(() => {
      const index = tracks.findIndex((item) => item.id === track?.id);
      const nextTrack = tracks[wrap(index + 1, tracks.length)];
      if (!nextTrack) return;
      if (sessionActiveOnChannel) cueWithoutPlayback(channel.href, nextTrack.id);
      else setCueId(nextTrack.id);
    }, TRACK_TIME);
    return () => window.clearTimeout(timer);
  }, [restored, playing, providerMode, track?.id, tracks, sessionActiveOnChannel, channel.href, cueWithoutPlayback]);

  useEffect(() => {
    if (!onStation || seeking || foreignSession || !track || (providerMode && !confirmedId)) return;
    const row = document.getElementById(track.id);
    row?.setAttribute("data-on-air", playing ? "playing" : "paused");
    row?.querySelector(".track__cue")?.setAttribute("aria-current", "true");
    return () => {
      row?.removeAttribute("data-on-air");
      row?.querySelector(".track__cue")?.removeAttribute("aria-current");
    };
  }, [onStation, playing, seeking, track, providerMode, confirmedId, foreignSession]);

  function chooseTrack(
    targetBand: TunerBand,
    targetChannel: Channel,
    list: RadioTrack[],
    index: number,
    direction = 1,
    play = !effectivePaused,
  ) {
    if (media.hasProvider || sessionActiveOnChannel) {
      const selected = media.selectInSession(stationInfo(targetBand, targetChannel, list), index, direction, play);
      setCueId(selected?.id ?? null);
      return;
    }
    const requested = list[index];
    setCueId(requested?.id ?? null);
  }

  function moveTrack(direction: number, play = snapshot?.playing ?? !effectivePaused) {
    if (!playbackTracks.length || seeking) return;
    const index = playbackTracks.findIndex((item) => item.id === selectedTrack?.id);
    const next = wrap((index < 0 ? 0 : index) + direction, playbackTracks.length);
    if (foreignSession) media.selectInSession(foreignSession, next, direction, play);
    else chooseTrack(band, channel, playbackTracks, next, direction, play);
  }

  function tune(next: number, nextBand = bandIndex) {
    const selected = presetAt(bands, nextBand);
    const station = presetAt(selected.stations, next);
    const list = (station.href === currentHref && pageTracks.length ? pageTracks : setlists[station.href]) ?? station.tracks;
    const reduce = matchMedia(REDUCED_MOTION).matches;
    const continuePlaying = snapshot?.playing ?? !effectivePaused;
    const scanId = ++scan.current;
    window.clearTimeout(lockTimer.current);
    const changeBand = nextBand !== bandIndex;
    setStaticShift(Math.random());
    const setDial = () => {
      if (scan.current !== scanId) return;
      setBandIndex(nextBand);
      setChannelIndex(next);
      if (changeBand) {
        setLockedIndex(next);
        setCueId(null);
        setSwitched(true);
      }
      setSeeking(!reduce);
    };
    const lock = () => {
      if (scan.current !== scanId) return;
      setLockedIndex(next);
      setSeeking(false);
      chooseTrack(selected, station, list, 0, 1, continuePlaying);
      setAnnouncement(`Tuned to ${station.name}, ${selected.name}`);
    };
    // A new world is a tuning sweep inside the receiver: the skin and backdrop follow in CSS,
    // and nothing outside the receiver is snapshotted or redrawn.
    setDial();
    if (reduce) lock();
    else lockTimer.current = window.setTimeout(lock, changeBand ? BAND_SCAN_TIME : SCAN_TIME);
  }

  function cueRow(id: string) {
    if (!currentHref || !id) return;
    const index = pageTracks.findIndex((item) => item.id === id || (id.startsWith("playlist-") && item.id.startsWith(id.replace(/^playlist-/, "track-") + "-")));
    if (index < 0 || (onStation && (!media.hasProvider || sessionActiveOnChannel) && selectedTrack?.id === pageTracks[index]?.id)) return;
    scan.current += 1;
    window.clearTimeout(lockTimer.current);
    setBandIndex(defaultBand);
    setChannelIndex(initialBand.defaultStation);
    setLockedIndex(initialBand.defaultStation);
    setSeeking(false);
    const targetStation = presetAt(initialBand.stations, initialBand.defaultStation);
    chooseTrack(initialBand, targetStation, pageTracks, index, 1, snapshot?.playing ?? !effectivePaused);
  }

  function onTunerEvent(event: Event) {
    if (event.type === TUNE_STATION && event instanceof CustomEvent) {
      const index = band.stations.findIndex((station) => station.href === event.detail);
      if (index >= 0 && index !== channelIndex) tune(index);
    } else if (event.type === FRAGMENT_JUMP && event instanceof CustomEvent && event.detail instanceof HTMLElement) {
      cueRow(event.detail.id);
    } else if (event.type === "hashchange") {
      cueRow(fragmentId());
    } else if (event.target instanceof Element) {
      const row = event.target.closest(".track__cue")?.closest(".track");
      if (row) cueRow(row.id);
    }
  }

  useEffect(() => {
    document.addEventListener("click", onTunerEvent);
    window.addEventListener(TUNE_STATION, onTunerEvent);
    window.addEventListener(FRAGMENT_JUMP, onTunerEvent);
    window.addEventListener("hashchange", onTunerEvent);
    return () => {
      document.removeEventListener("click", onTunerEvent);
      window.removeEventListener(TUNE_STATION, onTunerEvent);
      window.removeEventListener(FRAGMENT_JUMP, onTunerEvent);
      window.removeEventListener("hashchange", onTunerEvent);
    };
  });

  // Depend on unavailableVersion so playability updates after track failures.
  void media.unavailableVersion;
  const canStartProvider = media.hasPlayable(tracks, provider.id);
  const canActivate = !foreignSession && canStartProvider
    && (!sessionActiveOnChannel || media.status === "idle" || media.status === "failed" || media.streamBlocked);
  const pauseControl = providerMode
    ? snapshot?.playing ?? !effectivePaused
    : Boolean(track) && !canActivate && !effectivePaused;
  const playLabel = pauseControl ? "Pause radio" : canActivate ? `Play on ${provider.label}` : "Play radio";

  function togglePlayback() {
    if (providerMode && selectedTrack) {
      if (pauseControl) media.pause();
      else media.play();
    } else if (canActivate) {
      const index = tracks.findIndex((item) => item.id === selectedTrack?.id);
      const started = media.startStation(stationInfo(band, channel, tracks), Math.max(0, index), true);
      if (started) setCueId(started.id);
    } else if (sessionActiveOnChannel) {
      if (pauseControl) media.pause();
      else media.play();
    } else {
      setPaused((previous) => !previous);
    }
  }

  const emptyTitle = channel.kind === "talk" ? "Talk radio" : channel.musicStyle;
  const emptyDetail = channel.kind === "custom" ? "Plays your own music" : "No documented setlist";
  const cueTitle = seeking ? "Tuning…" : track?.title ?? emptyTitle;
  const cueArtist = seeking ? candidate.name : track?.artist ?? emptyDetail;
  useEffect(() => {
    const text = [artistText.current];
    const update = () => {
      for (const item of text) {
        if (item) item.tabIndex = item.scrollHeight > item.clientHeight || item.scrollWidth > item.clientWidth ? 0 : -1;
      }
      const line = songText.current;
      const run = songRun.current;
      // About 55px a second, so a long title reads comfortably.
      setMarquee(line && run && run.offsetWidth > line.clientWidth + 1 ? Math.max(6, run.offsetWidth / 55) : 0);
    };
    const observer = new ResizeObserver(update);
    for (const item of [...text, songText.current, songRun.current]) {
      if (!item) continue;
      item.scrollTop = 0;
      item.scrollLeft = 0;
      observer.observe(item);
    }
    update();
    return () => observer.disconnect();
  }, [cueTitle, cueArtist, band.id]);

  const notice = localMessage || media.message || (media.status === "failed"
    ? `${provider.label} didn’t load, so the setlist moves on without sound.`
    : providerMode
      ? snapshot?.isPreview
        ? `30-second previews. Sign in to ${provider.label} in this browser for full tracks.`
        : ""
      : sessionActiveOnChannel && media.streamBlocked && tracks.length
        ? noProviderTracks(provider.label)
        : "");
  const standby = providerMode
    ? connecting
      ? `Cueing on ${provider.label}…`
      : playing
        ? `Playing via ${provider.label}`
        : `Paused on ${provider.label}`
    : canStartProvider
      ? `Press play to listen on ${provider.label}`
      : `No ${provider.label} tracks on this station`;
  const trackAt = playbackTracks.findIndex((item) => item.id === track?.id);
  const upNext = trackAt < 0 ? [] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    .map((offset) => playbackTracks[wrap(trackAt + offset, playbackTracks.length)])
    .filter((item, index, list): item is RadioTrack => Boolean(item) && item?.id !== track?.id && list.indexOf(item) === index);

  // The needle and its label slide on the compositor: a share of the scale's width, never `left`.
  const needleAt = `calc(${needle} * (100cqw - 100%)) 0`;
  const identityStation = foreignSession && !seeking
    ? { ...foreignSession.stationMark, href: foreignSession.stationHref, name: foreignSession.stationName }
    : candidate;
  const linkStation = identityStation.href !== currentHref;
  const identity = (
    <>
      <span className="tuner__tile">
        {identityStation.logo ? (
          <LogoPlate key={identityStation.href} logo={identityStation.logo} size="tuner" eager />
        ) : (
          <span key={identityStation.href} className="tuner__code" data-frequency={identityStation.isFrequency}>{identityStation.code}</span>
        )}
      </span>
      {/*
        A fixed-height block: name (the link to the station's page), then frequency and style; keyed,
        so tuning replaces it. A station without a logo shows its frequency on the tile instead.
      */}
      <span key={identityStation.href} className="tuner__meta">
        {linkStation ? (
          <Link className="tuner__station" href={identityStation.href} title={`Open ${identityStation.name} station page`}>{identityStation.name}</Link>
        ) : (
          <span className="tuner__station" title={identityStation.name}>{identityStation.name}</span>
        )}
        <span className="tuner__style" title={identityStation.kind === "talk" ? "Talk radio" : identityStation.musicStyle}>
          {identityStation.isFrequency && identityStation.logo ? <span className="tuner__frequency">FM {identityStation.code}</span> : null}
          {identityStation.kind === "talk" ? "Talk radio" : identityStation.musicStyle}
        </span>
        {!linkStation && onStation && track ? (
          <a href={`#${track.id}`} className="tuner__jump">Show in setlist <span aria-hidden="true">↓</span></a>
        ) : null}
      </span>
    </>
  );
  // The dial sizes its station tiles from how many share it.
  const dialStyle: CSSProperties & Record<"--count", number> = { "--count": count };
  const marqueeStyle: CSSProperties & Record<"--marquee-time", string> = { "--marquee-time": `${marquee.toFixed(1)}s` };
  const tunerStyle: CSSProperties & Record<"--static-shift", string> = { "--static-shift": `${-Math.round(staticShift * 420)}ms` };
  const shortWorld = (name: string) => name === "Vice City" ? "VC" : name === "San Andreas" ? "SA" : name;

  return (
    // The receiver is one object across pages: on an in-app navigation it morphs into its new place.
    <ViewTransition name="receiver" share="receiver-morph" default="none">
      <div
        className="tuner"
        data-game={band.id}
        data-station={channel.href}
        data-multi={multi}
        data-seeking={seeking}
        data-switched={switched}
        data-playing={playing}
        data-provider={provider.id}
        style={tunerStyle}
        aria-label="Radio tuner"
        role="region"
        tabIndex={-1}
      >
        <div className="tuner__face">
          <div className="tuner__plate">
            {multi ? (
              <div
                className="tuner__presets js-only"
                role="group"
                aria-label="Game presets"
                // The hover pill slides to the key under the pointer (CSS, from these properties).
                onPointerMove={(event) => {
                  const box = event.currentTarget.getBoundingClientRect();
                  const key = event.target instanceof Element ? event.target.closest("button") : null;
                  if (key) {
                    const rect = key.getBoundingClientRect();
                    event.currentTarget.style.setProperty("--hx", `${rect.left - box.left}px`);
                    event.currentTarget.style.setProperty("--hw", `${rect.width}px`);
                    event.currentTarget.dataset.hover = "true";
                  }
                }}
                onPointerLeave={(event) => { event.currentTarget.dataset.hover = "false"; }}
              >
                {bands.map((preset, index) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-world={preset.id}
                    onClick={() => { if (index !== bandIndex) tune(preset.defaultStation, index); }}
                    aria-label={preset.name}
                    aria-pressed={index === bandIndex}
                  >
                    <span className="tuner__preset-led" aria-hidden="true" />
                    <span className="tuner__preset-long" aria-hidden="true">
                      {preset.shortName.length > 3 ? preset.shortName : `GTA ${preset.shortName}`}
                    </span>
                    <span className="tuner__preset-short" aria-hidden="true">{shortWorld(preset.shortName)}</span>
                  </button>
                ))}
              </div>
            ) : <span className="tuner__band">{world.deck}</span>}
            <button
              type="button"
              className="tuner__live js-only"
              aria-pressed={live.status === "live"}
              aria-describedby={liveNoteId}
              data-state={live.status}
              disabled={live.status === "starting"}
              title={LIVE_NOTE}
              onClick={() => {
                if (live.status === "live") live.stop();
                else void live.start();
              }}
            >
              <span className="tuner__live-chip">
                <span className="tuner__live-led" aria-hidden="true" />
                {/* On a narrow receiver the switch is just its lamp and this level icon. */}
                <svg className="tuner__live-icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 10v3M6.5 6v7M10 3v10M13.5 8v5" />
                </svg>
                {/* One line of text, so the label and its state share a baseline. */}
                <span className="tuner__live-text">
                  Visualizer{" "}
                  <span className="tuner__live-state">
                    {live.status === "live" ? "live from this tab" : live.status === "starting" ? "connecting…" : "simulated"}
                  </span>
                </span>
              </span>
            </button>
            <span id={liveNoteId} className="visually-hidden">{LIVE_NOTE}</span>
          </div>

          <div className="tuner__glass">
            <div className="tuner__screen">
              {/* "here": the station this page is about, whose logo and name the page header already shows. */}
              <div className="tuner__identity" data-here={!linkStation} data-on-page={currentHref ? true : undefined}>{identity}</div>
              <div className="tuner__program">
                <span className="tuner__status">
                  <span className="tuner__status-led" aria-hidden="true" />
                  {seeking ? "Tuning" : connecting ? "Cueing track" : track ? (playing ? "Now playing" : "Paused") : "On this station"}
                </span>
                {/*
                  Title and artist, one line each. Keyed by what they show, so a new track replaces them
                  rather than moving them.
                */}
                <div key={`${band.id}|${cueTitle}|${cueArtist}`} className="tuner__now">
                  <span
                    className="tuner__song"
                    ref={songText}
                    title={cueTitle}
                    data-marquee={marquee > 0}
                    style={marqueeStyle}
                  >
                    <span className="tuner__song-track">
                      <span className="tuner__song-run" ref={songRun}>{cueTitle}</span>
                      {marquee > 0 ? <span className="tuner__song-run" aria-hidden="true">{cueTitle}</span> : null}
                    </span>
                  </span>
                  <span className="tuner__artist" ref={artistText} title={cueArtist}>{cueArtist}</span>
                </div>
                {/* The meter fills what the title leaves of this column (a strip on a phone). */}
                <ReceiverMeter source={meterSource} analyser={live.analyser} world={band.id} />
              </div>
              {upNext.length ? (
                <div className="tuner__next" aria-hidden={seeking}>
                  <span className="tuner__next-label">Up next</span>
                  <ol>
                    {seeking ? null : upNext.map((item, index) => (
                      <li key={item.id}>
                        <span className="tuner__next-n">{String(index + 1).padStart(2, "0")}</span>
                        <span className="tuner__next-title">{item.title}</span>
                        <span className="tuner__next-artist">{item.artist}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
              <div className="tuner__controls">
                <div className="tuner__transport js-only" role="group" aria-label="Playback">
                  <button type="button" aria-label="Previous track" disabled={playbackTracks.length < 2} onClick={() => moveTrack(-1)}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 5l-8 5 8 5z M4 5h2v10H4z" /></svg>
                  </button>
                  <button type="button" className="tuner__play" disabled={!track} aria-label={playLabel} onClick={togglePlayback}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d={pauseControl ? "M5 4h3v12H5z M12 4h3v12h-3z" : "M6 4l10 6-10 6z"} /></svg>
                  </button>
                  <button type="button" aria-label="Next track" disabled={playbackTracks.length < 2} onClick={() => moveTrack(1)}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5l8 5-8 5z M14 5h2v10h-2z" /></svg>
                  </button>
                </div>
                <div className="tuner__deck js-reserve">
                  <div className="tuner__stream">
                    <div className="tuner__providers js-only" role="group" aria-label="Playback provider">
                      {MEDIA_PROVIDERS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          data-provider={item.id}
                          aria-pressed={item.id === provider.id}
                          onClick={() => media.selectProvider(item.id)}
                        >
                          <span className="tuner__provider-led" aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="tuner__standby">
                      <span>{standby}</span>
                    </p>
                  </div>
                  <p className="tuner__message" role="status">{notice}</p>
                </div>
              </div>
            </div>
            <div className="tuner__dial" data-density={density} style={dialStyle}>
              <div className="tuner__dial-inner">
                <div className="tuner__scale" aria-hidden="true">
                  <ol className="tuner__marks" key={band.id}>
                    {band.stations.map((station, index) => (
                      <li
                        key={station.href}
                        className="tuner__mark"
                        style={{ left: `${index / lastPreset * 100}%` }}
                        data-tuned={index === lockedIndex}
                        data-under={index === channelIndex}
                      >
                        {station.logo ? (
                          <LogoPlate logo={station.logo} size="sm" />
                        ) : (
                          <span className="tuner__mark-code">{station.code}</span>
                        )}
                        <span className="tuner__mark-name">{station.name}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="tuner__ticks" />
                  <div className="tuner__needle" style={{ translate: needleAt }} />
                  <span className="tuner__needle-label" style={{ translate: needleAt }}>{candidate.name}</span>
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
          </div>

          <span className="visually-hidden" role="status">{announcement}</span>
        </div>
      </div>
    </ViewTransition>
  );
}
