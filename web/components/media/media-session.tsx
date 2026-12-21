"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { Icon } from "../icon";
import type { RadioTrack } from "@/lib/radio";
import type { StationLogo } from "@/lib/station-logo";
import {
  DEFAULT_PROVIDER_ID,
  getMediaProvider,
  isProviderId,
  mediaKey,
  trackMediaRef,
  type AnyMediaProvider,
  type PlaybackState,
  type ProviderId,
} from "./index";
import { useMediaPlayer, type PlayerStatus } from "./use-media-player";

export interface SessionStation {
  bandId: string;
  stationHref: string;
  stationName: string;
  stationMark: {
    logo: StationLogo | null;
    code: string;
    isFrequency: boolean;
    musicStyle: string;
    kind: string;
  };
  tracks: RadioTrack[];
}

export interface ActiveSession extends SessionStation {
  trackKey: string;
}

const PROVIDER_STORAGE_KEY = "archive-radio:provider";
const providerListeners = new Set<() => void>();
let memoryProvider: ProviderId = DEFAULT_PROVIDER_ID;

function readStoredProvider(): ProviderId {
  try {
    const raw = window.localStorage.getItem(PROVIDER_STORAGE_KEY);
    if (isProviderId(raw)) {
      memoryProvider = raw;
      return raw;
    }
  } catch {
    // Fall back to in-memory preference when localStorage is unavailable.
  }
  return memoryProvider;
}

function writeStoredProvider(id: ProviderId) {
  memoryProvider = id;
  try {
    window.localStorage.setItem(PROVIDER_STORAGE_KEY, id);
  } catch {
    // Switching still works when localStorage is unavailable.
  }
  for (const listener of providerListeners) listener();
}

function subscribeProvider(listener: () => void) {
  providerListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === PROVIDER_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    providerListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function noProviderTracks(label: string) {
  return `No playable tracks on ${label}. Try another service or station.`;
}

function wrap(index: number, length: number) {
  return (index + length) % length;
}

export function findPlayableTrack(
  tracks: RadioTrack[],
  index: number,
  direction: number,
  providerId: ProviderId,
  unavailable: ReadonlySet<string>,
): RadioTrack | undefined {
  if (!tracks.length) return undefined;
  for (let offset = 0; offset < tracks.length; offset += 1) {
    const track = tracks[wrap(index + offset * direction, tracks.length)];
    const ref = trackMediaRef(track, providerId);
    if (ref && !unavailable.has(mediaKey(providerId, ref.id))) return track;
  }
  return undefined;
}

interface MediaSessionContextValue {
  providerId: ProviderId;
  provider: AnyMediaProvider;
  status: PlayerStatus;
  hasProvider: boolean;
  snapshot: PlaybackState | null;
  paused: boolean;
  session: ActiveSession | null;
  streamBlocked: boolean;
  message: string;
  unavailableVersion: number;
  slot: RefObject<HTMLDivElement | null>;
  isUnavailable(providerId: ProviderId, mediaId: string): boolean;
  hasPlayable(tracks: RadioTrack[], targetProviderId?: ProviderId): boolean;
  tell(text: string): void;
  startStation(station: SessionStation, startIndex: number, autoplay: boolean): RadioTrack | undefined;
  selectInSession(
    station: SessionStation,
    index: number,
    direction: number,
    autoplay: boolean,
    fromError?: boolean,
  ): RadioTrack | undefined;
  play(): void;
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  selectProvider(nextId: ProviderId): void;
  syncStationTracks(stationHref: string, tracks: RadioTrack[]): void;
}

const MediaSessionContext = createContext<MediaSessionContextValue | null>(null);

export function MediaPlayerProvider({ children }: { children: ReactNode }) {
  const providerId = useSyncExternalStore(
    subscribeProvider,
    readStoredProvider,
    () => DEFAULT_PROVIDER_ID,
  );
  const provider = getMediaProvider(providerId);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [paused, setPaused] = useState(false);
  const [streamBlocked, setStreamBlocked] = useState(false);
  const [message, setMessage] = useState("");
  const [unavailableVersion, setUnavailableVersion] = useState(0);

  const unavailable = useRef(new Set<string>());
  const sessionRef = useRef<ActiveSession | null>(null);
  const pausedRef = useRef(false);
  const providerRef = useRef<AnyMediaProvider>(provider);
  const messageTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    providerRef.current = provider;
  }, [provider]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => () => {
    window.clearTimeout(messageTimer.current);
  }, []);

  function tell(text: string) {
    window.clearTimeout(messageTimer.current);
    setMessage(text);
    if (text) {
      messageTimer.current = window.setTimeout(() => setMessage(""), 4300);
    }
  }

  function advanceSession(direction: number, fromError: boolean) {
    const active = sessionRef.current;
    const currentProvider = providerRef.current;
    if (!active || !active.tracks.length) return;
    const currentIndex = active.tracks.findIndex((item) => item.id === active.trackKey);
    const nextIndex = wrap((currentIndex < 0 ? 0 : currentIndex) + direction, active.tracks.length);
    const requested = active.tracks[nextIndex];
    const playable = findPlayableTrack(active.tracks, nextIndex, direction, currentProvider.id, unavailable.current);
    const selected = playable ?? requested;
    if (!playable) {
      tell(noProviderTracks(currentProvider.label));
      setStreamBlocked(true);
      const nextSession = selected ? { ...active, trackKey: selected.id } : active;
      sessionRef.current = nextSession;
      setSession(nextSession);
      player.destroy();
      return;
    }
    if (fromError) tell(`${currentProvider.label} couldn’t play a track. Skipped ahead.`);
    else if (playable.id !== requested?.id) tell(`Skipped a track without a ${currentProvider.label} link.`);
    const nextSession = { ...active, trackKey: playable.id };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setStreamBlocked(false);
    player.select({
      trackKey: playable.id,
      media: playable.media,
      autoplay: !fromError || !pausedRef.current,
    });
  }

  const player = useMediaPlayer(provider, {
    onEnded(trackKey) {
      if (sessionRef.current?.trackKey !== trackKey) return;
      advanceSession(1, false);
    },
    onUnavailable(trackKey, mediaId) {
      if (sessionRef.current?.trackKey !== trackKey) return;
      unavailable.current.add(mediaKey(providerRef.current.id, mediaId));
      setUnavailableVersion((count) => count + 1);
      advanceSession(1, true);
    },
    onAutoplayBlocked(trackKey) {
      if (sessionRef.current?.trackKey !== trackKey) return;
      pausedRef.current = true;
      setPaused(true);
      tell("Autoplay was blocked by your browser. Press play to start.");
    },
    onPauseChange(nextPaused) {
      pausedRef.current = nextPaused;
      setPaused(nextPaused);
    },
  });

  const hasProvider = player.status === "ready" || player.status === "loading";

  function isUnavailable(targetProviderId: ProviderId, mediaId: string) {
    return unavailable.current.has(mediaKey(targetProviderId, mediaId));
  }

  function hasPlayable(tracks: RadioTrack[], targetProviderId: ProviderId = provider.id) {
    return tracks.some((item) => {
      const ref = trackMediaRef(item, targetProviderId);
      return Boolean(ref && !unavailable.current.has(mediaKey(targetProviderId, ref.id)));
    });
  }

  function startStation(station: SessionStation, startIndex: number, autoplay: boolean) {
    const requested = station.tracks[startIndex];
    const playable = findPlayableTrack(station.tracks, Math.max(0, startIndex), 1, provider.id, unavailable.current);
    if (!playable) {
      setStreamBlocked(true);
      tell(noProviderTracks(provider.label));
      return undefined;
    }
    if (playable.id !== requested?.id) {
      tell(`Skipped a track without a ${provider.label} link.`);
    }
    const nextSession: ActiveSession = { ...station, trackKey: playable.id };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setStreamBlocked(false);
    pausedRef.current = !autoplay;
    setPaused(!autoplay);
    player.start(playable.id, playable.media, autoplay, provider);
    return playable;
  }

  function selectInSession(
    station: SessionStation,
    index: number,
    direction: number,
    autoplay: boolean,
    fromError = false,
  ) {
    const requested = station.tracks[index];
    const playable = findPlayableTrack(station.tracks, Math.max(0, index), direction, provider.id, unavailable.current);
    const selected = playable ?? requested;
    if (station.tracks.length) {
      if (!playable) tell(noProviderTracks(provider.label));
      else if (fromError) tell(`${provider.label} couldn’t play a track. Skipped ahead.`);
      else if (playable.id !== requested?.id) tell(`Skipped a track without a ${provider.label} link.`);
    }
    const nextSession: ActiveSession = { ...station, trackKey: selected?.id ?? "" };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setStreamBlocked(!playable);
    if (playable) {
      pausedRef.current = !autoplay;
      setPaused(!autoplay);
    }
    if (playable) player.start(playable.id, playable.media, autoplay, provider);
    else player.destroy();
    return selected;
  }

  function stop() {
    player.destroy();
    sessionRef.current = null;
    setSession(null);
    setStreamBlocked(false);
    tell("");
  }

  function play() {
    pausedRef.current = false;
    setPaused(false);
    player.play();
  }

  function pause() {
    pausedRef.current = true;
    setPaused(true);
    player.pause();
  }

  function selectProvider(nextId: ProviderId) {
    if (nextId === providerId) return;
    const nextProvider = getMediaProvider(nextId);
    const active = sessionRef.current;
    const wasMounted = hasProvider || active !== null;
    // Always stop and destroy the previous provider before switching.
    player.destroy();
    tell("");
    providerRef.current = nextProvider;
    writeStoredProvider(nextId);
    if (!wasMounted || !active) {
      setStreamBlocked(false);
      return;
    }
    const currentIndex = Math.max(0, active.tracks.findIndex((item) => item.id === active.trackKey));
    const requested = active.tracks[currentIndex];
    const playable = findPlayableTrack(active.tracks, currentIndex, 1, nextId, unavailable.current);
    if (!playable) {
      const nextSession: ActiveSession = { ...active, trackKey: requested?.id ?? active.trackKey };
      sessionRef.current = nextSession;
      setSession(nextSession);
      setStreamBlocked(true);
      tell(noProviderTracks(nextProvider.label));
      return;
    }
    if (playable.id !== requested?.id) {
      tell(`Skipped a track without a ${nextProvider.label} link.`);
    }
    const shouldAutoplay = !pausedRef.current;
    const nextSession: ActiveSession = { ...active, trackKey: playable.id };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setStreamBlocked(false);
    player.start(playable.id, playable.media, shouldAutoplay, nextProvider);
  }

  function syncStationTracks(stationHref: string, tracks: RadioTrack[]) {
    const active = sessionRef.current;
    if (!active || active.stationHref !== stationHref) return;
    if (tracks.length <= active.tracks.length) return;
    const nextSession: ActiveSession = { ...active, tracks };
    sessionRef.current = nextSession;
    setSession(nextSession);
  }

  return (
    <MediaSessionContext.Provider
      value={{
        providerId,
        provider,
        status: player.status,
        hasProvider,
        snapshot: player.snapshot,
        paused,
        session,
        streamBlocked,
        message,
        unavailableVersion,
        slot: player.slot,
        isUnavailable,
        hasPlayable,
        tell,
        startStation,
        selectInSession,
        play,
        pause,
        stop,
        seek: player.seek,
        selectProvider,
        syncStationTracks,
      }}
    >
      {children}
    </MediaSessionContext.Provider>
  );
}

export function useMediaSession(): MediaSessionContextValue {
  const context = useContext(MediaSessionContext);
  if (!context) throw new Error("useMediaSession must be used inside MediaPlayerProvider");
  return context;
}

export function MediaPlayerHost() {
  const { provider, status, session, streamBlocked, slot, stop, pause, play, paused } = useMediaSession();
  const [compact, setCompact] = useState(false);
  const mounted = status === "loading" || status === "ready";
  const activeTrack = session?.tracks.find((track) => track.id === session.trackKey);
  const externalHref = provider.id === "youtube"
    ? (activeTrack?.media.youtube ? provider.externalUrl(activeTrack.media.youtube) : null)
    : (activeTrack?.media.spotify ? provider.externalUrl(activeTrack.media.spotify) : null);
  const externalLabel = provider.id === "youtube" && activeTrack?.media.youtube?.kind === "art-track"
    ? "Open on YouTube Music"
    : `Open on ${provider.label}`;

  return (
    <section
      className="media-host js-only"
      aria-label={`${provider.label} player`}
      data-provider={provider.id}
      data-layout={provider.capabilities.layout}
      data-status={status}
      data-active={mounted && !streamBlocked}
      data-compact={compact}
    >
      <div className="shell media-host__inner">
        <div className="media-host__head">
          {compact && <button type="button" aria-label={paused ? "Resume playback" : "Pause playback"} onClick={paused ? play : pause}>
            <Icon name={paused ? "play" : "pause"} size={18} />
          </button>}
          <div className="media-host__meta">
            <span className="media-host__now">
              {activeTrack && session
                ? `${activeTrack.title} — ${activeTrack.artist} · ${session.stationName}`
                : status === "failed"
                  ? `${provider.label} didn’t load.`
                  : `Press Play in the radio to listen on ${provider.label}.`}
            </span>
          </div>
          {externalHref && !compact ? (
            <a className="media-host__link" href={externalHref} target="_blank" rel="external noreferrer">
              {externalLabel}
            </a>
          ) : null}
          <button type="button" aria-label={compact ? "Expand player" : "Minimize player"} title={compact ? "Expand player" : "Minimize player"}
            onClick={() => setCompact(!compact)}>
            <Icon name={compact ? "up" : "down"} size={18} />
          </button>
          <button type="button" aria-label="Stop and close player" title="Stop and close player" onClick={() => { setCompact(false); stop(); }}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div
          className="media-host__slot"
          data-provider={provider.id}
          data-layout={provider.capabilities.layout}
          data-mounted={mounted}
          ref={slot}
        />
      </div>
    </section>
  );
}
