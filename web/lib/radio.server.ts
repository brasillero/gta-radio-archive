import "server-only";

import type { StationView } from "./catalog.server";
import type { RadioTrack } from "./radio";

function radioTrack({ anchor, recording, appearance }: StationView["playlists"][number]["tracks"][number]): RadioTrack {
  return { id: anchor, title: recording.title, artist: recording.artistCredit, spotifyUrl: appearance.spotifyUrl };
}

export function radioTracks(view: StationView): RadioTrack[] {
  return view.playlists.flatMap(({ tracks }) => tracks.map(radioTrack));
}

export function initialRadioTracks(view: StationView): RadioTrack[] {
  const tracks = radioTracks(view);
  const initial = tracks.slice(0, 5);
  const playable = tracks.find((track) => track.spotifyUrl);
  // Keep the Play control actionable while the first-party setlist request is in flight.
  if (playable && !initial.includes(playable)) initial.push(playable);
  return initial;
}
