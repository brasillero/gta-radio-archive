"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { RadioSetlists, RadioTrack, TrackMedia, YouTubeTrackKind } from "@/lib/radio";
import type { StationLogo } from "@/lib/station-logo";
import { getWorld } from "@/lib/worlds";
import { plural } from "@/lib/format";
import { Icon } from "./icon";
import { ShareRadio } from "./share-radio";
import { StationRail, gameName } from "./station-rail";
import { TrackProgress } from "./track-progress";
import { FRAGMENT_JUMP } from "./fragment-links";
import { useLiveAudio, type LiveEnd } from "./live-audio";
import { MEDIA_PROVIDERS, mediaKey, trackMediaRef } from "./media";
import { noProviderTracks, useMediaSession, type SessionStation } from "./media/media-session";
import { recallRadio, rememberRadio } from "./radio-memory";
import { ReceiverMeter, type MeterSource } from "./receiver-meter";
import { LogoPlate } from "./station-logo";
import { TUNED_STATION, TUNE_STATION } from "./tune-preset";

interface Channel {
  href: string;
  name: string;
  logo: StationLogo | null;
  musicStyle: string;
  host: string | null;
  count: number;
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

const LIVE_NOTE = "The meter normally simulates the beat. To follow the audio, share this tab with sound. Nothing is recorded, stored or sent.";
// The switch's own state and tooltip explain the live visualizer; only a failed start says why.
const LIVE_ENDINGS: Readonly<Record<LiveEnd, string>> = {
  stopped: "",
  denied: "Live visualizer not started: the tab wasn’t shared.",
  "no-audio": "No tab audio was shared. Tick “Also share tab audio” to use the live visualizer.",
  ended: "",
  hidden: "",
  failed: "The live visualizer couldn’t read the tab’s sound.",
};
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
  scenes,
}: {
  bands: TunerBand[];
  defaultBand: number;
  currentHref?: string;
  scenes?: ReactNode[];
}) {
  const media = useMediaSession();
  const initialBand = presetAt(bands, defaultBand);
  const [bandIndex, setBandIndex] = useState(defaultBand);
  const [channelIndex, setChannelIndex] = useState(initialBand.defaultStation);
  const [showVisualizer, setShowVisualizer] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const queueButton = useRef<HTMLButtonElement>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [cueId, setCueId] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [pageTracks, setPageTracks] = useState<RadioTrack[]>(EMPTY_TRACKS);
  const [setlists, setSetlists] = useState<RadioSetlists>({});
  const [announcement, setAnnouncement] = useState("");
  const [localMessage, setLocalMessage] = useState("");
  const provider = media.provider;
  const messageTimer = useRef<number | undefined>(undefined);
  const initialMediaRef = useRef(media);

  const band = presetAt(bands, bandIndex);
  const channel = presetAt(band.stations, channelIndex);
  const multi = bands.length > 1;
  const onStation = currentHref === channel.href;
  const tracks = (onStation && pageTracks.length ? pageTracks : setlists[channel.href]) ?? channel.tracks;

  const sessionActiveOnChannel = media.session?.stationHref === channel.href;
  const foreignSession = !sessionActiveOnChannel && media.hasProvider && !media.streamBlocked ? media.session : null;
  const sessionTracks = sessionActiveOnChannel ? media.session?.tracks : undefined;
  const playbackTracks = foreignSession?.tracks ?? (sessionTracks && sessionTracks.length > tracks.length ? sessionTracks : tracks);
  // The provider can advance on its own. Preserve that choice when the embed is closed.
  const currentKey = sessionActiveOnChannel ? media.session?.trackKey : null;
  if (currentKey && currentKey !== cueId) setCueId(currentKey);
  const effectiveCueId = foreignSession?.trackKey || currentKey || cueId;
  const track = playbackTracks.find((item) => item.id === effectiveCueId) ?? playbackTracks[0];
  function tellLocal(text: string) {
    window.clearTimeout(messageTimer.current);
    setLocalMessage(text);
    messageTimer.current = window.setTimeout(() => setLocalMessage(""), 4300);
  }

  const live = useLiveAudio((reason) => { if (LIVE_ENDINGS[reason]) tellLocal(LIVE_ENDINGS[reason]); });

  const trackRef = trackMediaRef(track, provider.id);
  const providerMode = Boolean((sessionActiveOnChannel || foreignSession) && media.hasProvider && !media.streamBlocked && trackRef);
  const snapshot = providerMode && media.snapshot?.trackKey === track?.id ? media.snapshot : null;
  const connecting = providerMode && !media.paused && (!snapshot || snapshot.buffering);
  const playing = Boolean(snapshot?.playing && !snapshot.buffering);
  const continuePlayback = providerMode && !media.paused;
  const meterSource: MeterSource = live.status === "live"
    ? { kind: "live" }
    : snapshot && trackRef
      ? { kind: "track", seed: mediaKey(provider.id, trackRef.id), playing, position: snapshot.position, duration: snapshot.duration }
      : { kind: "standby" };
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
        setRestored(true);
        return;
      }
      let restoredFromSession = false;
      if (activeSession && (!currentHref || activeSession.stationHref === currentHref)) {
        const sessionBand = bands.findIndex((item) => item.id === activeSession.bandId);
        const sessionStation = sessionBand >= 0
          ? bands[sessionBand]?.stations.findIndex((item) => item.href === activeSession.stationHref) ?? -1
          : -1;
        if (sessionBand >= 0 && sessionStation >= 0) {
          setBandIndex(sessionBand);
          setChannelIndex(sessionStation);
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
          setCueId(memory?.track ?? null);
        }
      }
      setRestored(true);
    });
    return () => {
      window.cancelAnimationFrame(restoreFrame);
      window.clearTimeout(messageTimer.current);
    };
  }, [bands, currentHref, initialBand, multi]);

  useEffect(() => {
    let canceled = false;
    void requestSetlists(band.href).then((lists) => {
      if (!canceled) {
        setSetlists((previous) => ({ ...previous, ...lists }));
        setLoadError((href) => href === band.href ? "" : href);
      }
    }).catch(() => {
      if (!canceled) setLoadError(band.href);
    });
    return () => { canceled = true; };
  }, [band.href, attempt]);

  // Keep the shared playback session updated once full setlist tracks load.
  const { syncStationTracks } = media;
  useEffect(() => {
    if (sessionActiveOnChannel && tracks.length) {
      syncStationTracks(channel.href, tracks);
    }
  }, [sessionActiveOnChannel, channel.href, tracks, syncStationTracks]);

  useEffect(() => {
    if (!restored || foreignSession) return;
    rememberRadio({
      band: band.id,
      station: channel.href,
      // A remembered track may be outside the initial set; retain it while the full set loads.
      track: effectiveCueId ?? track?.id ?? null,
    }, multi);
  }, [restored, band.id, channel.href, effectiveCueId, track?.id, multi, foreignSession]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(TUNED_STATION, { detail: foreignSession?.stationHref ?? channel.href }));
  }, [channel.href, foreignSession?.stationHref]);

  useEffect(() => {
    if (!onStation || foreignSession || !track) return;
    const row = document.getElementById(track.id);
    row?.setAttribute("data-on-air", playing ? "playing" : "paused");
    const button = row?.querySelector(".track__cue");
    const label = button?.getAttribute("aria-label");
    button?.setAttribute("aria-current", "true");
    if (playing && label) button?.setAttribute("aria-label", label.replace(/^Play /, "Pause "));
    return () => {
      row?.removeAttribute("data-on-air");
      button?.removeAttribute("aria-current");
      if (label) button?.setAttribute("aria-label", label);
    };
  }, [onStation, playing, track, foreignSession]);

  function chooseTrack(
    targetBand: TunerBand,
    targetChannel: Channel,
    list: RadioTrack[],
    index: number,
    direction = 1,
    play = continuePlayback,
  ) {
    if (play || media.session) {
      const selected = media.selectInSession(stationInfo(targetBand, targetChannel, list), index, direction, play);
      setCueId(selected?.id ?? null);
      return;
    }
    const requested = list[index];
    setCueId(requested?.id ?? null);
  }

  function moveTrack(direction: number, play = continuePlayback) {
    if (!playbackTracks.length) return;
    const index = playbackTracks.findIndex((item) => item.id === track?.id);
    const next = wrap((index < 0 ? 0 : index) + direction, playbackTracks.length);
    if (foreignSession) media.selectInSession(foreignSession, next, direction, play);
    else chooseTrack(band, channel, playbackTracks, next, direction, play);
  }

  function tune(next: number, nextBand = bandIndex) {
    const selected = presetAt(bands, nextBand);
    const station = presetAt(selected.stations, next);
    const list = (station.href === currentHref && pageTracks.length ? pageTracks : setlists[station.href]) ?? station.tracks;
    setBandIndex(nextBand);
    setChannelIndex(next);
    setQueueOpen(false);
    media.tell("");
    chooseTrack(selected, station, list, 0);
    setAnnouncement(`Tuned to ${station.name}, ${selected.name}`);
  }

  const available = media.hasPlayable(playbackTracks);
  const playLabel = continuePlayback ? "Pause radio" : `Play on ${provider.label}`;
  const trackAt = playbackTracks.findIndex((item) => item.id === track?.id);

  function togglePlayback() {
    if (providerMode) {
      if (continuePlayback) media.pause();
      else media.play();
    } else if (available) {
      const started = media.startStation(stationInfo(band, channel, playbackTracks), Math.max(0, trackAt), true);
      if (started) setCueId(started.id);
    }
  }

  function cueRow(id: string, explicitPlay = false) {
    if (!currentHref || !id) return;
    const index = pageTracks.findIndex((item) => item.id === id || (id.startsWith("playlist-") && item.id.startsWith(id.replace(/^playlist-/, "track-") + "-")));
    if (index < 0) return;
    const requested = pageTracks[index];
    if (explicitPlay && requested && !media.hasPlayable([requested])) {
      const row = document.getElementById(id);
      const feedback = row?.querySelector(".track__feedback");
      if (feedback) {
        feedback.textContent = `Unavailable on ${provider.label}. Try a different service.`;
        window.setTimeout(() => { feedback.textContent = ""; }, 5000);
      }
      return;
    }
    if (onStation && !foreignSession && track?.id === pageTracks[index]?.id) {
      if (explicitPlay) togglePlayback();
      return;
    }
    setBandIndex(defaultBand);
    setChannelIndex(initialBand.defaultStation);
    const targetStation = presetAt(initialBand.stations, initialBand.defaultStation);
    chooseTrack(initialBand, targetStation, pageTracks, index, 1, explicitPlay || continuePlayback);
  }

  function onTunerEvent(event: Event) {
    if (event.type === TUNE_STATION && event instanceof CustomEvent) {
      const index = band.stations.findIndex((station) => station.href === event.detail);
      if (index >= 0 && (index !== channelIndex || foreignSession)) tune(index);
    } else if (event.type === FRAGMENT_JUMP && event instanceof CustomEvent && event.detail instanceof HTMLElement) {
      cueRow(event.detail.id);
    } else if (event.type === "hashchange") {
      cueRow(fragmentId());
    } else if (event.target instanceof Element) {
      const row = event.target.closest(".track__cue")?.closest(".track");
      if (row) cueRow(row.id, true);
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

  const hasNext = playbackTracks.some((item) => item.id !== track?.id && media.hasPlayable([item]));
  const upNext = queueOpen
    ? playbackTracks.slice(trackAt + 1).concat(playbackTracks.slice(0, trackAt)).filter((item) => media.hasPlayable([item]))
    : [];
  const notice = localMessage || media.message || (media.status === "failed" && sessionActiveOnChannel
    ? `${provider.label} didn’t load. Press play to retry or switch services.`
    : track && !available ? noProviderTracks(provider.label)
    : snapshot?.isPreview ? "Spotify preview. Sign in to Spotify for full tracks." : "");
  const identity = foreignSession
    ? { ...foreignSession.stationMark, href: foreignSession.stationHref, name: foreignSession.stationName }
    : channel;
  const sameStation = Boolean(onStation && !foreignSession);
  const status = connecting ? "Connecting…" : playing ? "Now playing" : providerMode ? "Paused" : "";
  const emptyDetail = channel.kind === "custom" ? "Plays your own music in the game" : "No documented setlist";
  const title = track?.title ?? channel.name;
  const artist = track?.artist ?? emptyDetail;
  const shortHost = channel.host && channel.host.length < 50 && !channel.host.includes("\n") ? channel.host : null;

  return (
    <div className="tuner" data-game={band.id} data-station={foreignSession?.stationHref ?? channel.href}
      data-multi={multi} data-playing={playing} role="region" aria-label="Radio tuner" tabIndex={-1}>
      <div className="tuner__stage">
        {multi && (
          <>
            <div className="home-horizon" key={band.id}>{scenes?.[bandIndex]}</div>
            <div className="shell tuner__feature">
              <div className="record" key={identity.href} aria-hidden="true">
                {identity.logo ? <LogoPlate logo={identity.logo} size="tuner" eager /> : <span>{identity.code}</span>}
              </div>
              <div className="tuner__identity">
                <Link href={band.href} className="location">
                  <Icon name="pin" size={18} /> {world.city}, {world.era}{world.city !== gameName(band) && <> <i /> {gameName(band)}</>}
                </Link>
                <h2 className="tuner__station" data-long={identity.name.length > 18}>
                  <Link href={identity.href}>{identity.name}</Link>
                </h2>
                <p className="tuner__style">
                  <span>{identity.musicStyle}</span>
                  {shortHost && <><i /><span>Hosted by {shortHost}</span></>}
                </p>
                <Link className="tracklist-link" href={identity.href}>
                  <Icon name="list" /> {channel.count ? `View tracklist · ${plural(channel.count, "track")}` : "Station details"}
                </Link>
              </div>
            </div>
          </>
        )}
        <div className={multi ? "shell" : undefined}>
          <div className="deck">
            {!multi && (
              <div className="deck__station">
                {identity.logo && <LogoPlate logo={identity.logo} size="sm" />}
                {sameStation ? <span>{identity.name}</span> : <Link href={identity.href}>{identity.name}</Link>}
                {sameStation && track && <a href={`#${track.id}`}>Show in tracklist</a>}
                {foreignSession && <button type="button" onClick={() => tune(channelIndex)}>Tune {channel.name}</button>}
              </div>
            )}
            <div className="deck__row">
              <div className="tuner__transport js-only" role="group" aria-label="Playback">
                <button type="button" aria-label="Previous track" disabled={playbackTracks.length < 2} onClick={() => moveTrack(-1)}>
                  <Icon name="previous" size={24} />
                </button>
                <button type="button" className="tuner__play ts-button" disabled={!available} aria-label={playLabel} title={playLabel} onClick={togglePlayback}>
                  <Icon name={continuePlayback ? "pause" : "play"} size={28} />
                </button>
                <button type="button" aria-label="Next track" disabled={playbackTracks.length < 2} onClick={() => moveTrack(1)}>
                  <Icon name="next" size={24} />
                </button>
              </div>
              <div className="tuner__now">
                <strong className="tuner__song" title={title} data-long={title.length > 22}>{title}</strong>
                <span className="tuner__artist" title={artist}>{status && <em>{status} · </em>}{artist}</span>
              </div>
              <div className="deck__progress">
                {(playing || live.status === "live") &&
                  <ReceiverMeter source={meterSource} analyser={live.analyser} world={band.id} />}
                <TrackProgress key={track?.id} snapshot={snapshot} seek={provider.capabilities.seek ? media.seek : undefined} />
              </div>
              <div className="tuner__providers js-only" role="group" aria-label="Playback provider">
                {MEDIA_PROVIDERS.map((item) => (
                  <button key={item.id} type="button" data-provider={item.id}
                    aria-pressed={item.id === provider.id} onClick={() => { setQueueOpen(false); media.selectProvider(item.id); }}>
                    <Icon name={item.id} size={21} /> {item.label}
                  </button>
                ))}
              </div>
              <div className="deck__tools js-only">
                <button type="button" className="tuner__live" aria-pressed={live.status === "live"}
                  disabled={live.status === "starting"} aria-label="Live visualizer" aria-expanded={showVisualizer}
                  title={live.status === "live" ? "Stop live visualizer" : "Live visualizer settings"}
                  onClick={() => { if (live.status === "live") live.stop(); else setShowVisualizer(!showVisualizer); }}>
                  <Icon name="levels" size={22} />
                </button>
                <button type="button" ref={queueButton} aria-expanded={queueOpen && hasNext} disabled={!hasNext}
                  aria-label="Up next" title="Up next" onClick={() => setQueueOpen(!queueOpen)}>
                  <Icon name="queue" size={23} />
                </button>
                <ShareRadio name={identity.name} href={identity.href} track={track} />
              </div>
            </div>
            {showVisualizer && <div className="visualizer-prompt">
              <p>{LIVE_NOTE}</p>
              <button type="button" className="button" onClick={() => { setShowVisualizer(false); void live.start(); }}>Share tab audio</button>
              <button type="button" className="button button--quiet" onClick={() => setShowVisualizer(false)}>Cancel</button>
            </div>}
            {notice && <p className="tuner__message" role="status">{notice}</p>}
            {loadError === band.href && !onStation &&
              <p className="tuner__message" role="status">Only the first tracks loaded. <button type="button"
                onClick={() => { setLoadError(""); setAttempt(attempt + 1); }}>Retry</button></p>}
            {queueOpen && upNext.length > 0 && (
              <section className="queue" onKeyDown={(event) => {
                if (event.key === "Escape") { setQueueOpen(false); queueButton.current?.focus(); }
              }}>
                <h3>Up next</h3>
                <ol>
                  {upNext.map((item) => (
                    <li key={item.id}>
                      <button type="button" onClick={() => {
                        const index = playbackTracks.indexOf(item);
                        if (foreignSession) media.selectInSession(foreignSession, index, 1, true);
                        else chooseTrack(band, channel, playbackTracks, index, 1, true);
                        setQueueOpen(false);
                        queueButton.current?.focus();
                      }}>
                        <Icon name="play" size={16} /><strong>{item.title}</strong><span>{item.artist}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      </div>
      {multi && <StationRail bands={bands} band={band} selected={channelIndex} tune={tune} />}
      <span className="visually-hidden" role="status">{announcement}</span>
    </div>
  );
}
