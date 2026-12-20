import type { SpotifyTrackRef, YouTubeTrackRef } from "@/lib/radio";

export type ProviderId = "youtube" | "spotify";

export interface PlaybackState {
  trackKey: string;
  playing: boolean;
  buffering: boolean;
  /** Playback position in seconds. */
  position: number;
  /** Track duration in seconds. */
  duration: number;
  isPreview?: boolean;
}

export interface PlayerEvents {
  /** Whole provider status; "failed" means the provider could not load (script blocked, timeout). */
  onStatus(s: "loading" | "ready" | "failed"): void;
  onState(s: PlaybackState): void;
  onEnded(trackKey: string): void;
  /** This track only failed -> radio skips ahead with a notice. */
  onUnavailable(trackKey: string, mediaId: string): void;
  onAutoplayBlocked(trackKey: string): void;
}

export interface PlayerAdapter<Ref> {
  load(trackKey: string, ref: Ref, autoplay: boolean): void;
  play(): void;
  pause(): void;
  clear(): void;
  seek?(seconds: number): void;
  destroy(): void;
}

export interface MediaProvider<K extends ProviderId, Ref> {
  id: K;
  label: string;
  capabilities: { seek: boolean; layout: "video" | "compact" };
  externalUrl(ref: Ref): string;
  mount(
    slot: HTMLElement,
    initial: { trackKey: string; ref: Ref; autoplay: boolean },
    events: PlayerEvents,
  ): PlayerAdapter<Ref>;
}

export interface MediaRefMap {
  spotify: SpotifyTrackRef;
  youtube: YouTubeTrackRef;
}

export type AnyMediaProvider = {
  [K in ProviderId]: MediaProvider<K, MediaRefMap[K]>;
}[ProviderId];
