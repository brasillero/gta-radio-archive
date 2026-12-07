export interface RadioTrack {
  id: string;
  title: string;
  artist: string;
  spotifyUrl: string | null;
}

export type RadioSetlists = Record<string, RadioTrack[]>;
