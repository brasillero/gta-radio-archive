import type { SpotifyTrackRef } from "@/lib/radio";
import type { MediaProvider, PlayerAdapter } from "./types";

interface PlaybackUpdate {
  playingURI: string;
  isPaused: boolean;
  isBuffering: boolean;
  duration: number;
  position: number;
}

interface SpotifyEvents {
  ready: Record<string, never>;
  playback_started: Pick<PlaybackUpdate, "playingURI">;
  playback_update: PlaybackUpdate;
  error: { code: string; recoverable?: boolean };
}

interface EmbedController {
  addListener<K extends keyof SpotifyEvents>(event: K, callback: (event: { data: SpotifyEvents[K] }) => void): void;
  loadEntity(uri: string): void;
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}

interface IFrameAPI {
  createController(
    element: HTMLElement,
    options: { uri: string; width: string; height: number; theme?: "dark" },
    callback: (controller: EmbedController) => void,
  ): void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameAPI) => void;
  }
}

const API_SRC = "https://open.spotify.com/embed/iframe-api/v1";
let apiPromise: Promise<IFrameAPI> | undefined;

function loadSpotifyApi(): Promise<IFrameAPI> {
  apiPromise ??= new Promise<IFrameAPI>((resolve, reject) => {
    const script = document.createElement("script");
    const deadline = window.setTimeout(fail, 8500);
    function fail() {
      window.clearTimeout(deadline);
      delete window.onSpotifyIframeApiReady;
      script.remove();
      reject(new Error("Spotify iFrame API did not load"));
    }
    window.onSpotifyIframeApiReady = (api) => {
      window.clearTimeout(deadline);
      resolve(api);
    };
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

function spotifyUri(id: string) {
  return `spotify:track:${id}`;
}

export const spotifyProvider: MediaProvider<"spotify", SpotifyTrackRef> = {
  id: "spotify",
  label: "Spotify",
  capabilities: { seek: false, layout: "compact" },
  externalUrl(ref) {
    return `https://open.spotify.com/track/${ref.id}`;
  },
  mount(slot, initial, events): PlayerAdapter<SpotifyTrackRef> {
    let destroyed = false;
    let controller: EmbedController | null = null;
    let target: HTMLDivElement | undefined;
    let current = { ...initial };
    let ready = false;
    let loadedUri: string | null = null;
    let timeout: number | undefined;
    let selectionCleared = false;
    let ended = false;
    let restarting = false;
    let lastTrackKey: string | null = null;
    let lastPosition = 0;
    let lastDuration = 0;

    function fail() {
      if (destroyed) return;
      destroyed = true;
      window.clearTimeout(timeout);
      controller?.destroy();
      controller = null;
      target?.remove();
      target = undefined;
      ready = false;
      loadedUri = null;
      events.onStatus("failed");
    }

    function waitForReady() {
      ready = false;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(fail, 12000);
      events.onStatus("loading");
    }

    function load(trackKey: string, ref: SpotifyTrackRef, autoplay: boolean) {
      if (destroyed) return;
      const repeat = selectionCleared || ended || current.trackKey !== trackKey;
      selectionCleared = false;
      current = { trackKey, ref, autoplay };
      ended = false;
      restarting = false;
      lastTrackKey = trackKey;
      lastPosition = 0;
      lastDuration = 0;
      if (!controller) return;
      const nextUri = spotifyUri(ref.id);
      if (loadedUri !== nextUri) {
        loadedUri = nextUri;
        waitForReady();
        controller.loadEntity(nextUri);
      } else if (ready && autoplay) {
        if (repeat) {
          restarting = true;
          controller.restart();
        } else {
          controller.play();
        }
      } else if (ready) {
        controller.pause();
      }
    }

    events.onStatus("loading");
    void loadSpotifyApi().then((api) => {
      if (destroyed) return;
      const active = current;
      target = document.createElement("div");
      slot.append(target);
      const initialUri = spotifyUri(active.ref.id);
      loadedUri = initialUri;
      waitForReady();
      // The dark theme draws the player on black instead of a colour taken from the album art.
      api.createController(target, { uri: initialUri, width: "100%", height: 80, theme: "dark" }, (embed) => {
        if (destroyed) {
          embed.destroy();
          target?.remove();
          return;
        }
        controller = embed;
        embed.addListener("ready", () => {
          if (destroyed) return;
          window.clearTimeout(timeout);
          ready = true;
          events.onStatus("ready");
          if (current.autoplay) embed.play();
        });
        embed.addListener("playback_started", ({ data }) => {
          const selected = current;
          if (destroyed || spotifyUri(selected.ref.id) !== data.playingURI) return;
          ended = false;
          const sameTrack = lastTrackKey === selected.trackKey;
          const duration = sameTrack ? lastDuration : 0;
          const position = sameTrack ? lastPosition : 0;
          events.onState({
            trackKey: selected.trackKey,
            playing: true,
            buffering: false,
            position,
            duration,
            isPreview: duration > 0 && duration <= 31,
          });
        });
        embed.addListener("playback_update", ({ data }) => {
          const selected = current;
          if (destroyed || spotifyUri(selected.ref.id) !== data.playingURI || ended) return;
          if (restarting && data.position > 1500) return;
          restarting = false;
          const position = data.position / 1000;
          const duration = data.duration / 1000;
          lastTrackKey = selected.trackKey;
          lastPosition = position;
          lastDuration = duration;
          events.onState({
            trackKey: selected.trackKey,
            playing: !data.isPaused,
            buffering: data.isBuffering,
            position,
            duration,
            isPreview: duration > 0 && duration <= 31,
          });
          if (data.duration > 0 && data.position >= data.duration) {
            ended = true;
            events.onEnded(selected.trackKey);
          }
        });
        embed.addListener("error", ({ data }) => {
          const selected = current;
          if (destroyed || ended || data.recoverable) return;
          if (data.code !== "invalid_uri" && data.code !== "playback_error") return;
          ended = true;
          events.onUnavailable(selected.trackKey, selected.ref.id);
        });
        // The selected track can change while the SDK is loading or creating its iframe.
        const desiredUri = spotifyUri(current.ref.id);
        if (desiredUri !== initialUri) {
          loadedUri = desiredUri;
          waitForReady();
          embed.loadEntity(desiredUri);
        }
      });
    }).catch(() => {
      if (!destroyed) fail();
    });

    function pause() {
      if (destroyed) return;
      current.autoplay = false;
      controller?.pause();
    }

    return {
      load,
      play() {
        if (destroyed) return;
        current.autoplay = true;
        if (!controller) return;
        if (lastTrackKey === current.trackKey && lastPosition > 0) controller.resume();
        else controller.play();
      },
      pause,
      clear() {
        selectionCleared = true;
        pause();
      },
      destroy() {
        destroyed = true;
        window.clearTimeout(timeout);
        controller?.destroy();
        controller = null;
        target?.remove();
        target = undefined;
        ready = false;
        loadedUri = null;
      },
    };
  },
};
