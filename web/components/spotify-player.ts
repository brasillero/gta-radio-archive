"use client";

import { useEffect, useRef, useState } from "react";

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

export function spotifyUri(url: string | null | undefined) {
  if (!url) return null;
  return `spotify:track:${new URL(url).pathname.split("/").at(-1)}`;
}

type Status = "idle" | "loading" | "ready" | "failed";

interface Request {
  id: string;
  uri: string;
  play: boolean;
}

interface Snapshot {
  id: string;
  playing: boolean;
  buffering: boolean;
  duration: number;
  position: number;
}

export function useSpotify(onAdvance: (id: string, unavailableUri?: string) => void, onPauseChange: (paused: boolean) => void) {
  const slot = useRef<HTMLDivElement>(null);
  const controller = useRef<EmbedController | null>(null);
  const selection = useRef<Request | null>(null);
  const pending = useRef(false);
  const mounted = useRef(true);
  const activation = useRef(0);
  const ready = useRef(false);
  const loaded = useRef<string | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  const ended = useRef(false);
  const restarting = useRef(false);
  const advance = useRef(onAdvance);
  const [status, setStatus] = useState<Status>("idle");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    advance.current = onAdvance;
  }, [onAdvance]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      activation.current += 1;
      window.clearTimeout(timeout.current);
      controller.current?.destroy();
      controller.current = null;
    };
  }, []);

  function fail() {
    activation.current += 1;
    window.clearTimeout(timeout.current);
    controller.current?.destroy();
    controller.current = null;
    pending.current = false;
    ready.current = false;
    loaded.current = null;
    setSnapshot(null);
    setStatus("failed");
  }

  function waitForReady() {
    ready.current = false;
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(fail, 12000);
    setStatus("loading");
  }

  function select(request: Request | null) {
    const previous = selection.current;
    selection.current = request;
    const repeat = ended.current || previous?.id !== request?.id;
    ended.current = false;
    restarting.current = false;
    setSnapshot(null);
    const embed = controller.current;
    if (!request) {
      embed?.pause();
      return;
    }
    if (!embed) return;
    if (loaded.current !== request.uri) {
      loaded.current = request.uri;
      waitForReady();
      embed.loadEntity(request.uri);
    } else if (ready.current && request.play) {
      if (repeat) {
        restarting.current = true;
        embed.restart();
      } else {
        embed.play();
      }
    }
  }

  function start(request: Request) {
    select(request);
    if (pending.current || controller.current) return;
    pending.current = true;
    setStatus("loading");
    const token = ++activation.current;
    let target: HTMLDivElement | undefined;
    void loadSpotifyApi().then((api) => {
      const current = selection.current ?? request;
      if (!mounted.current || token !== activation.current || !slot.current) return;
      target = document.createElement("div");
      slot.current.append(target);
      loaded.current = current.uri;
      waitForReady();
      // The dark theme draws the player on black instead of a colour taken from the album art.
      api.createController(target, { uri: current.uri, width: "100%", height: 80, theme: "dark" }, (embed) => {
        if (!mounted.current || token !== activation.current) {
          embed.destroy();
          return;
        }
        controller.current = embed;
        pending.current = false;
        embed.addListener("ready", () => {
          if (token !== activation.current) return;
          window.clearTimeout(timeout.current);
          ready.current = true;
          setStatus("ready");
          if (selection.current?.play) embed.play();
        });
        embed.addListener("playback_started", ({ data }) => {
          const active = selection.current;
          if (token !== activation.current || active?.uri !== data.playingURI) return;
          ended.current = false;
          onPauseChange(false);
          setSnapshot((previous) => ({
            id: active.id,
            playing: true,
            buffering: false,
            duration: previous?.id === active.id ? previous.duration : 0,
            position: previous?.id === active.id ? previous.position : 0,
          }));
        });
        embed.addListener("playback_update", ({ data }) => {
          const active = selection.current;
          if (token !== activation.current || active?.uri !== data.playingURI || ended.current) return;
          if (restarting.current && data.position > 1500) return;
          restarting.current = false;
          if (!data.isBuffering) onPauseChange(data.isPaused);
          setSnapshot({
            id: active.id,
            playing: !data.isPaused,
            buffering: data.isBuffering,
            duration: data.duration,
            position: data.position,
          });
          if (data.duration > 0 && data.position >= data.duration) {
            ended.current = true;
            advance.current(active.id);
          }
        });
        embed.addListener("error", ({ data }) => {
          const active = selection.current;
          if (token !== activation.current || !active || ended.current || data.recoverable) return;
          if (data.code !== "invalid_uri" && data.code !== "playback_error") return;
          ended.current = true;
          advance.current(active.id, active.uri);
        });
        // The selected track can change while the SDK is loading or creating its iframe.
        if (selection.current && selection.current.uri !== current.uri) select(selection.current);
      });
    }).catch(() => {
      target?.remove();
      if (mounted.current && token === activation.current) fail();
    });
  }

  function transport(play: boolean) {
    if (selection.current) selection.current.play = play;
    if (play) {
      if (snapshot?.position) controller.current?.resume();
      else controller.current?.play();
    } else controller.current?.pause();
  }

  return { slot, status, snapshot, start, select, transport };
}
