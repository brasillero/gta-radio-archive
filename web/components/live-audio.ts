"use client";

import { useEffect, useRef, useState } from "react";
import { canCaptureTabAudio } from "@/lib/tab-audio";

/**
 * Tab audio capture for the receiver's live visualizer. The Spotify player is a cross-origin
 * iframe, so its audio can't be read directly; with the user's permission the browser can share
 * this tab's own sound instead. The stream goes into an AnalyserNode and nowhere else: nothing
 * is recorded, stored or sent, and the stream stops when the visualizer is turned off.
 */

/** Options newer than TypeScript's DOM typings; each is ignored by browsers that don't know it. */
interface TabCaptureOptions extends DisplayMediaStreamOptions {
  preferCurrentTab?: boolean;
  selfBrowserSurface?: "include" | "exclude";
  surfaceSwitching?: "include" | "exclude";
  systemAudio?: "include" | "exclude";
}

interface TabAudioConstraints extends MediaTrackConstraints {
  /** False keeps the tab's own sound playing while it is shared (the default, stated for clarity). */
  suppressLocalAudioPlayback?: boolean;
}

export type LiveStatus = "off" | "starting" | "live";
export type LiveEnd = "stopped" | "denied" | "no-audio" | "ended" | "hidden" | "failed";

export function useLiveAudio(onEnd: (reason: LiveEnd) => void) {
  const [status, setStatus] = useState<LiveStatus>("off");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const session = useRef<{ stream: MediaStream; context: AudioContext } | null>(null);
  const attempt = useRef(0);
  const ended = useRef(onEnd);

  useEffect(() => {
    ended.current = onEnd;
  }, [onEnd]);

  function release() {
    attempt.current += 1;
    const current = session.current;
    session.current = null;
    if (current) {
      for (const track of current.stream.getTracks()) track.stop();
      void current.context.close().catch(() => {});
    }
    setAnalyser(null);
    setStatus("off");
  }

  function stop(reason: LiveEnd = "stopped") {
    const wasActive = session.current !== null || status !== "off";
    release();
    if (wasActive) ended.current(reason);
  }

  async function start() {
    if (session.current || !canCaptureTabAudio()) return;
    const token = ++attempt.current;
    setStatus("starting");
    const audio: TabAudioConstraints = {
      suppressLocalAudioPlayback: false,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
    const options: TabCaptureOptions = {
      video: true,
      audio,
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      surfaceSwitching: "exclude",
      systemAudio: "exclude",
    };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(options);
    } catch {
      if (token === attempt.current) {
        setStatus("off");
        ended.current("denied");
      }
      return;
    }
    // Only the sound is used; the picture is dropped at once.
    for (const track of stream.getVideoTracks()) {
      track.stop();
      stream.removeTrack(track);
    }
    const track = stream.getAudioTracks()[0];
    if (token !== attempt.current) {
      for (const leftover of stream.getTracks()) leftover.stop();
      return;
    }
    if (!track || track.readyState !== "live") {
      for (const leftover of stream.getTracks()) leftover.stop();
      setStatus("off");
      ended.current("no-audio");
      return;
    }
    try {
      const context = new AudioContext({ latencyHint: "interactive" });
      const node = context.createAnalyser();
      node.fftSize = 4096;
      node.smoothingTimeConstant = 0.5;
      node.minDecibels = -92;
      node.maxDecibels = -22;
      // Analysis only: the source is not connected to the speakers, so the music isn't doubled.
      context.createMediaStreamSource(new MediaStream([track])).connect(node);
      if (context.state === "suspended") await context.resume();
      session.current = { stream, context };
      track.addEventListener("ended", () => {
        if (session.current?.stream === stream) stop("ended");
      });
      setAnalyser(node);
      setStatus("live");
    } catch {
      for (const leftover of stream.getTracks()) leftover.stop();
      setStatus("off");
      ended.current("failed");
    }
  }

  useEffect(() => {
    if (status !== "live") return;
    const hide = () => {
      if (document.visibilityState === "hidden") stop("hidden");
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  });

  useEffect(() => () => {
    // Leaving the page (or this receiver) ends the share.
    attempt.current += 1;
    const current = session.current;
    session.current = null;
    if (current) {
      for (const track of current.stream.getTracks()) track.stop();
      void current.context.close().catch(() => {});
    }
  }, []);

  return { status, analyser, start, stop };
}
