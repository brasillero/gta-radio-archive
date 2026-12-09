"use client";

import { useEffect, useRef, useState } from "react";
import type { TrackMedia } from "@/lib/radio";
import { mountForTrack, type AnyMediaProvider, type BoundMediaAdapter } from "./index";
import type { PlaybackState } from "./types";

export type PlayerStatus = "idle" | "loading" | "ready" | "failed";

export interface MediaPlayerCallbacks {
  onEnded(trackKey: string): void;
  onUnavailable(trackKey: string, mediaId: string): void;
  onAutoplayBlocked(trackKey: string): void;
  onPauseChange(paused: boolean): void;
}

export function useMediaPlayer(provider: AnyMediaProvider, callbacks: MediaPlayerCallbacks) {
  const slot = useRef<HTMLDivElement>(null);
  const adapter = useRef<BoundMediaAdapter | null>(null);
  const activeTrackKey = useRef<string | null>(null);
  const session = useRef(0);
  const latestCallbacks = useRef(callbacks);
  const [status, setStatus] = useState<PlayerStatus>("idle");
  const [snapshot, setSnapshot] = useState<PlaybackState | null>(null);

  useEffect(() => {
    latestCallbacks.current = callbacks;
  }, [callbacks]);

  useEffect(() => () => {
    session.current += 1;
    adapter.current?.destroy();
    adapter.current = null;
  }, []);

  function start(trackKey: string, media: TrackMedia, autoplay: boolean) {
    activeTrackKey.current = trackKey;
    setSnapshot(null);
    if (adapter.current) {
      adapter.current.load(trackKey, media, autoplay);
      return;
    }
    if (!slot.current) return;
    const token = ++session.current;
    let failed = false;
    const mounted = mountForTrack(provider, slot.current, trackKey, media, autoplay, {
      onStatus(next) {
        if (token !== session.current) return;
        if (next === "failed") {
          failed = true;
          adapter.current = null;
          setSnapshot(null);
        }
        setStatus(next);
      },
      onState(state) {
        if (token !== session.current || state.trackKey !== activeTrackKey.current) return;
        if (!state.buffering) latestCallbacks.current.onPauseChange(!state.playing);
        setSnapshot(state);
      },
      onEnded(endedKey) {
        if (token !== session.current || endedKey !== activeTrackKey.current) return;
        latestCallbacks.current.onEnded(endedKey);
      },
      onUnavailable(unavailableKey, mediaId) {
        if (token !== session.current || unavailableKey !== activeTrackKey.current) return;
        latestCallbacks.current.onUnavailable(unavailableKey, mediaId);
      },
      onAutoplayBlocked(blockedKey) {
        if (token !== session.current || blockedKey !== activeTrackKey.current) return;
        latestCallbacks.current.onAutoplayBlocked(blockedKey);
      },
    });
    if (mounted && !failed && token === session.current) adapter.current = mounted;
  }

  function select(target: { trackKey: string; media: TrackMedia; autoplay: boolean } | null) {
    activeTrackKey.current = target?.trackKey ?? null;
    setSnapshot(null);
    if (!adapter.current) return;
    if (!target) {
      adapter.current.clear();
      return;
    }
    adapter.current.load(target.trackKey, target.media, target.autoplay);
  }

  function play() {
    adapter.current?.play();
  }

  function pause() {
    adapter.current?.pause();
  }

  function seek(seconds: number) {
    adapter.current?.seek?.(seconds);
  }

  return { slot, status, snapshot, start, select, play, pause, seek };
}
