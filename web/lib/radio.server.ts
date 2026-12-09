import "server-only";

import type { StationView } from "./catalog.server";
import type { RadioTrack, TrackMedia } from "./radio";

function trackMedia(media: StationView["playlists"][number]["tracks"][number]["appearance"]["media"]): TrackMedia {
  const result: TrackMedia = {};
  if (media.spotify) result.spotify = { id: media.spotify.id };
  if (media.youtube) {
    result.youtube = {
      id: media.youtube.id,
      kind: media.youtube.kind,
      ...(media.youtube.start !== undefined ? { start: media.youtube.start } : {}),
      ...(media.youtube.end !== undefined ? { end: media.youtube.end } : {}),
    };
  }
  return result;
}

function radioTrack({ anchor, recording, appearance }: StationView["playlists"][number]["tracks"][number]): RadioTrack {
  return { id: anchor, title: recording.title, artist: recording.artistCredit, media: trackMedia(appearance.media) };
}

export function radioTracks(view: StationView): RadioTrack[] {
  return view.playlists.flatMap(({ tracks }) => tracks.map(radioTrack));
}

export function initialRadioTracks(view: StationView): RadioTrack[] {
  const tracks = radioTracks(view);
  const initial = tracks.slice(0, 5);
  // Keep the Play control actionable while the first-party setlist request is in flight.
  for (const provider of ["spotify", "youtube"] as const) {
    const playable = tracks.find((track) => track.media[provider]);
    if (playable && !initial.includes(playable)) initial.push(playable);
  }
  return initial;
}
