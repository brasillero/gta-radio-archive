import type { YouTubeTrackRef } from "@/lib/radio";
import type { MediaProvider, PlayerAdapter } from "./types";

interface YTVideoLoadOptions {
  videoId: string;
  startSeconds?: number;
  endSeconds?: number;
}

interface YTPlayer {
  loadVideoById(options: YTVideoLoadOptions): void;
  cueVideoById(options: YTVideoLoadOptions): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData?(): { video_id?: string };
  destroy(): void;
}

interface YTPlayerVars {
  autoplay?: 0 | 1;
  playsinline?: 0 | 1;
  rel?: 0 | 1;
  enablejsapi?: 0 | 1;
  origin?: string;
  start?: number;
  end?: number;
}

interface YTPlayerOptions {
  host?: string;
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: YTPlayerVars;
  events?: {
    onReady?: (event: { target: YTPlayer }) => void;
    onStateChange?: (event: { target: YTPlayer; data: number }) => void;
    onError?: (event: { target: YTPlayer; data: number }) => void;
    onAutoplayBlocked?: (event: { target: YTPlayer }) => void;
  };
}

interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

const API_SRC = "https://www.youtube.com/iframe_api";
let apiPromise: Promise<YTNamespace> | undefined;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window !== "undefined" && window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  apiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const script = document.createElement("script");
    const previousReady = window.onYouTubeIframeAPIReady;
    const deadline = window.setTimeout(fail, 8500);
    let settled = false;

    function cleanup() {
      window.clearTimeout(deadline);
      if (window.onYouTubeIframeAPIReady === onReady) {
        window.onYouTubeIframeAPIReady = previousReady;
      }
    }

    function fail() {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      reject(new Error("YouTube IFrame Player API did not load"));
    }

    function onReady() {
      previousReady?.();
      if (settled) return;
      if (window.YT?.Player) {
        settled = true;
        cleanup();
        resolve(window.YT);
      } else {
        fail();
      }
    }

    window.onYouTubeIframeAPIReady = onReady;
    script.src = API_SRC;
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  }).catch((error: unknown) => {
    apiPromise = undefined;
    throw error;
  });
  return apiPromise;
}

function safeSeconds(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

function sameRef(a: YouTubeTrackRef, b: YouTubeTrackRef): boolean {
  return a.id === b.id && a.start === b.start && a.end === b.end;
}

export const youtubeProvider: MediaProvider<"youtube", YouTubeTrackRef> = {
  id: "youtube",
  label: "YouTube",
  capabilities: { seek: true, layout: "video" },
  externalUrl(ref) {
    const base = ref.kind === "art-track"
      ? "https://music.youtube.com/watch"
      : "https://www.youtube.com/watch";
    const params = new URLSearchParams({ v: ref.id });
    if (ref.start !== undefined) params.set("t", String(ref.start));
    return `${base}?${params.toString()}`;
  },
  mount(slot, initial, events): PlayerAdapter<YouTubeTrackRef> {
    let destroyed = false;
    let ytPlayer: YTPlayer | null = null;
    let wrapper: HTMLDivElement | undefined;
    let current = { ...initial };
    let ready = false;
    let selectionCleared = false;
    let ended = false;
    let expectingStart = true;
    let seenBeforeEnd = false;
    let loadedAt = Date.now();
    let loadSeq = 0;
    let readyTimeout: number | undefined;
    let pollTimer: number | undefined;
    let autoplayTimer: number | undefined;

    function clearAutoplayTimer() {
      window.clearTimeout(autoplayTimer);
      autoplayTimer = undefined;
    }

    function stopPolling() {
      window.clearInterval(pollTimer);
      pollTimer = undefined;
    }

    function teardownDom() {
      window.clearTimeout(readyTimeout);
      readyTimeout = undefined;
      clearAutoplayTimer();
      stopPolling();
      try { ytPlayer?.stopVideo(); } catch { /* ignore teardown errors */ }
      try { ytPlayer?.destroy(); } catch { /* ignore teardown errors */ }
      ytPlayer = null;
      wrapper?.remove();
      wrapper = undefined;
      ready = false;
    }

    function fail() {
      if (destroyed) return;
      destroyed = true;
      loadSeq += 1;
      teardownDom();
      events.onStatus("failed");
    }

    function isStaleVideo(): boolean {
      try {
        const videoId = ytPlayer?.getVideoData?.()?.video_id;
        return Boolean(videoId) && videoId !== current.ref.id;
      } catch {
        return false;
      }
    }

    function normalizedTiming() {
      let rawTime = 0;
      let rawDuration = 0;
      try {
        rawTime = safeSeconds(ytPlayer?.getCurrentTime?.());
        rawDuration = safeSeconds(ytPlayer?.getDuration?.());
      } catch {
        // Ignore transient reads while the iframe settles.
      }
      const start = current.ref.start ?? 0;
      const end = current.ref.end !== undefined
        ? (rawDuration > 0 ? Math.min(rawDuration, current.ref.end) : current.ref.end)
        : rawDuration;
      const duration = end > start ? end - start : 0;
      const position = Math.max(0, rawTime - start);
      return {
        rawTime,
        position: duration > 0 ? Math.min(position, duration) : position,
        duration,
      };
    }

    function emitState(playing: boolean, buffering: boolean) {
      if (destroyed || selectionCleared) return;
      const { position, duration } = normalizedTiming();
      events.onState({
        trackKey: current.trackKey,
        playing,
        buffering,
        position,
        duration,
      });
    }

    function armAutoplayCheck(seq: number) {
      clearAutoplayTimer();
      if (!current.autoplay) return;
      autoplayTimer = window.setTimeout(() => {
        if (destroyed || selectionCleared || ended || loadSeq !== seq || !current.autoplay || !ytPlayer) return;
        let state: number = YT_STATE.UNSTARTED;
        try {
          state = ytPlayer.getPlayerState();
        } catch {
          return;
        }
        if (state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING) return;
        current.autoplay = false;
        emitState(false, false);
        events.onAutoplayBlocked(current.trackKey);
      }, 3500);
    }

    function startPolling() {
      if (pollTimer !== undefined) return;
      pollTimer = window.setInterval(() => {
        if (destroyed || selectionCleared || ended || !ytPlayer) {
          stopPolling();
          return;
        }
        if (isStaleVideo()) return;
        let state: number = YT_STATE.UNSTARTED;
        try {
          state = ytPlayer.getPlayerState();
        } catch {
          stopPolling();
          return;
        }
        if (state !== YT_STATE.PLAYING) {
          stopPolling();
          return;
        }
        const { rawTime, position, duration } = normalizedTiming();
        if (current.ref.end !== undefined) {
          if (rawTime < current.ref.end - 0.5) seenBeforeEnd = true;
          if (seenBeforeEnd && rawTime >= current.ref.end - 0.15) {
            ended = true;
            stopPolling();
            clearAutoplayTimer();
            try { ytPlayer.pauseVideo(); } catch { /* ignore */ }
            events.onEnded(current.trackKey);
            return;
          }
        }
        events.onState({
          trackKey: current.trackKey,
          playing: true,
          buffering: false,
          position,
          duration,
        });
      }, 450);
    }

    function loadCurrentIntoPlayer() {
      if (!ytPlayer || !ready || destroyed) return;
      const seq = ++loadSeq;
      ended = false;
      expectingStart = true;
      seenBeforeEnd = false;
      loadedAt = Date.now();
      stopPolling();
      clearAutoplayTimer();
      const opts: YTVideoLoadOptions = {
        videoId: current.ref.id,
        startSeconds: current.ref.start ?? 0,
        ...(current.ref.end !== undefined ? { endSeconds: current.ref.end } : {}),
      };
      try {
        if (current.autoplay) {
          ytPlayer.loadVideoById(opts);
          armAutoplayCheck(seq);
        } else {
          ytPlayer.cueVideoById(opts);
        }
      } catch {
        ended = true;
        events.onUnavailable(current.trackKey, current.ref.id);
      }
    }

    events.onStatus("loading");
    void loadYouTubeApi().then((YT) => {
      if (destroyed) return;
      wrapper = document.createElement("div");
      wrapper.className = "media-host__frame";
      const target = document.createElement("div");
      wrapper.append(target);
      slot.append(wrapper);

      const playerVars: YTPlayerVars = {
        autoplay: 0,
        playsinline: 1,
        rel: 0,
        enablejsapi: 1,
        ...(window.location.origin.startsWith("http") ? { origin: window.location.origin } : {}),
        ...(current.ref.start !== undefined ? { start: current.ref.start } : {}),
        ...(current.ref.end !== undefined ? { end: current.ref.end } : {}),
      };

      const mountedRef = { ...current.ref };
      const mountedKey = current.trackKey;
      loadedAt = Date.now();
      readyTimeout = window.setTimeout(fail, 12000);

      try {
        ytPlayer = new YT.Player(target, {
          host: "https://www.youtube.com",
          width: 400,
          height: 225,
          videoId: mountedRef.id,
          playerVars,
          events: {
            onReady(event) {
              if (destroyed) {
                try { event.target.destroy(); } catch { /* ignore */ }
                wrapper?.remove();
                return;
              }
              if (ready) return;
              ytPlayer = event.target;
              window.clearTimeout(readyTimeout);
              readyTimeout = undefined;
              ready = true;
              events.onStatus("ready");
              if (selectionCleared) {
                try { event.target.stopVideo(); } catch { /* ignore */ }
                return;
              }
              if (current.trackKey !== mountedKey || !sameRef(current.ref, mountedRef)) {
                loadCurrentIntoPlayer();
              } else if (current.autoplay) {
                const seq = ++loadSeq;
                try { event.target.playVideo(); } catch { /* ignore */ }
                armAutoplayCheck(seq);
              } else {
                emitState(false, false);
              }
            },
            onStateChange(event) {
              if (destroyed || selectionCleared) return;
              if (isStaleVideo()) return;
              switch (event.data) {
                case YT_STATE.PLAYING: {
                  ended = false;
                  expectingStart = false;
                  if (current.ref.end !== undefined && normalizedTiming().rawTime < current.ref.end - 0.5) {
                    seenBeforeEnd = true;
                  }
                  clearAutoplayTimer();
                  emitState(true, false);
                  startPolling();
                  break;
                }
                case YT_STATE.BUFFERING: {
                  ended = false;
                  expectingStart = false;
                  clearAutoplayTimer();
                  stopPolling();
                  emitState(current.autoplay, true);
                  break;
                }
                case YT_STATE.PAUSED: {
                  stopPolling();
                  if (ended) return;
                  const { rawTime } = normalizedTiming();
                  if (
                    current.autoplay && !expectingStart && current.ref.end !== undefined
                    && seenBeforeEnd && rawTime >= current.ref.end - 0.5
                  ) {
                    ended = true;
                    clearAutoplayTimer();
                    events.onEnded(current.trackKey);
                    return;
                  }
                  if (expectingStart && current.autoplay) return;
                  current.autoplay = false;
                  clearAutoplayTimer();
                  emitState(false, false);
                  break;
                }
                case YT_STATE.CUED: {
                  stopPolling();
                  expectingStart = false;
                  if (!current.autoplay) emitState(false, false);
                  break;
                }
                case YT_STATE.ENDED: {
                  stopPolling();
                  clearAutoplayTimer();
                  if (ended) return;
                  if (expectingStart && Date.now() - loadedAt < 1000) return;
                  ended = true;
                  events.onEnded(current.trackKey);
                  break;
                }
              }
            },
            onAutoplayBlocked() {
              if (destroyed || selectionCleared || ended || !current.autoplay) return;
              clearAutoplayTimer();
              stopPolling();
              current.autoplay = false;
              emitState(false, false);
              events.onAutoplayBlocked(current.trackKey);
            },
            onError(event) {
              if (destroyed || selectionCleared || ended) return;
              ytPlayer = event.target;
              window.clearTimeout(readyTimeout);
              readyTimeout = undefined;
              stopPolling();
              clearAutoplayTimer();
              if (!ready) {
                ready = true;
                events.onStatus("ready");
              }
              ended = true;
              expectingStart = false;
              events.onUnavailable(current.trackKey, current.ref.id);
            },
          },
        });
      } catch {
        fail();
      }
    }).catch(() => {
      if (!destroyed) fail();
    });

    function load(trackKey: string, ref: YouTubeTrackRef, autoplay: boolean) {
      if (destroyed) return;
      selectionCleared = false;
      current = { trackKey, ref, autoplay };
      ended = false;
      if (!ready || !ytPlayer) return;
      loadCurrentIntoPlayer();
    }

    function pause() {
      if (destroyed) return;
      current.autoplay = false;
      clearAutoplayTimer();
      stopPolling();
      if (ready && ytPlayer) {
        try { ytPlayer.pauseVideo(); } catch { /* ignore */ }
      }
    }

    return {
      load,
      play() {
        if (destroyed || selectionCleared) return;
        current.autoplay = true;
        if (!ready || !ytPlayer) return;
        if (ended) {
          loadCurrentIntoPlayer();
          return;
        }
        const seq = ++loadSeq;
        try { ytPlayer.playVideo(); } catch { /* ignore */ }
        armAutoplayCheck(seq);
      },
      pause,
      clear() {
        if (destroyed) return;
        selectionCleared = true;
        current.autoplay = false;
        ended = false;
        loadSeq += 1;
        clearAutoplayTimer();
        stopPolling();
        if (ready && ytPlayer) {
          try { ytPlayer.stopVideo(); } catch { /* ignore */ }
        }
      },
      seek(seconds: number) {
        if (destroyed || selectionCleared || !ready || !ytPlayer) return;
        const targetSeconds = (current.ref.start ?? 0) + Math.max(0, seconds);
        try { ytPlayer.seekTo(targetSeconds, true); } catch { /* ignore */ }
      },
      destroy() {
        destroyed = true;
        loadSeq += 1;
        teardownDom();
      },
    };
  },
};
