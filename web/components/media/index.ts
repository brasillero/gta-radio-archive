import type { RadioTrack, TrackMedia } from "@/lib/radio";
import { spotifyProvider } from "./spotify";
import { youtubeProvider } from "./youtube";
import type { AnyMediaProvider, MediaRefMap, PlayerEvents, ProviderId } from "./types";

export const DEFAULT_PROVIDER_ID: ProviderId = "youtube";
export const MEDIA_PROVIDERS: readonly [AnyMediaProvider, ...AnyMediaProvider[]] = [youtubeProvider, spotifyProvider];

export function isProviderId(value: unknown): value is ProviderId {
  return value === "youtube" || value === "spotify";
}

export function getMediaProvider(id: ProviderId): AnyMediaProvider {
  return MEDIA_PROVIDERS.find((provider) => provider.id === id) ?? MEDIA_PROVIDERS[0];
}

export function trackMediaRef<K extends ProviderId>(track: RadioTrack | undefined, providerId: K): MediaRefMap[K] | undefined {
  return track?.media[providerId];
}

export function mediaKey(providerId: ProviderId, mediaId: string) {
  return `${providerId}:${mediaId}`;
}

export interface BoundMediaAdapter {
  load(trackKey: string, media: TrackMedia, autoplay: boolean): void;
  play(): void;
  pause(): void;
  clear(): void;
  seek?(seconds: number): void;
  destroy(): void;
}

export function mountForTrack(
  provider: AnyMediaProvider,
  slot: HTMLElement,
  trackKey: string,
  media: TrackMedia,
  autoplay: boolean,
  events: PlayerEvents,
): BoundMediaAdapter | null {
  switch (provider.id) {
    case "spotify": {
      const ref = media.spotify;
      if (!ref) return null;
      const adapter = provider.mount(slot, { trackKey, ref, autoplay }, events);
      return {
        load(nextKey, nextMedia, nextAutoplay) {
          if (nextMedia.spotify) adapter.load(nextKey, nextMedia.spotify, nextAutoplay);
          else adapter.clear();
        },
        play: () => adapter.play(),
        pause: () => adapter.pause(),
        clear: () => adapter.clear(),
        ...(adapter.seek ? { seek: (seconds: number) => adapter.seek?.(seconds) } : {}),
        destroy: () => adapter.destroy(),
      };
    }
    case "youtube": {
      const ref = media.youtube;
      if (!ref) return null;
      const adapter = provider.mount(slot, { trackKey, ref, autoplay }, events);
      return {
        load(nextKey, nextMedia, nextAutoplay) {
          if (nextMedia.youtube) adapter.load(nextKey, nextMedia.youtube, nextAutoplay);
          else adapter.clear();
        },
        play: () => adapter.play(),
        pause: () => adapter.pause(),
        clear: () => adapter.clear(),
        ...(adapter.seek ? { seek: (seconds: number) => adapter.seek?.(seconds) } : {}),
        destroy: () => adapter.destroy(),
      };
    }
  }
}

export { spotifyProvider, youtubeProvider };
export type { AnyMediaProvider, MediaProvider, MediaRefMap, PlaybackState, PlayerAdapter, PlayerEvents, ProviderId } from "./types";
