export interface SpotifyTrackRef {
  id: string;
}

export type YouTubeTrackKind = "art-track" | "official-video" | "other";

export interface YouTubeTrackRef {
  id: string;
  kind?: YouTubeTrackKind;
  start?: number;
  end?: number;
}

export interface TrackMedia {
  youtube?: YouTubeTrackRef;
  spotify?: SpotifyTrackRef;
}

export interface RadioTrack {
  id: string;
  title: string;
  artist: string;
  media: TrackMedia;
}

export type RadioSetlists = Record<string, RadioTrack[]>;
