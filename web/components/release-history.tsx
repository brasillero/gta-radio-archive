import type { GameView, PlaylistView } from "@/lib/catalog.server";
import { formatDate, keepPlatformsTogether, UNDATED_LABEL } from "@/lib/format";
import { SourceList } from "./source-list";
import { NoteText } from "./note-text";

/** One link per station, pointing at the first playlist this release added there. */
function introducedStations(playlists: PlaylistView[]): PlaylistView[] {
  const seen = new Set<string>();
  return playlists.filter((playlist) => {
    if (seen.has(playlist.station.slug)) return false;
    seen.add(playlist.station.slug);
    return true;
  });
}

export function ReleaseHistory({ game }: { game: GameView }) {
  return (
    <ol className="timeline">
      {game.releases.map(({ release, anchor, playlists }) => {
        const stations = introducedStations(playlists);
        return (
          <li key={release.id} id={anchor} className="timeline__item">
            <p className="timeline__date">
              {release.date ? <time dateTime={release.date}>{formatDate(release.date)}</time> : UNDATED_LABEL}
            </p>
            <h3 className="timeline__name">{keepPlatformsTogether(release.name)}</h3>
            <p className="timeline__scope">{release.scope}</p>
            <p className="timeline__notes">
              <NoteText text={release.notes} />
            </p>
            {stations.length > 0 ? (
              <div className="timeline__links">
                <p className="timeline__label" id={`${anchor}-added`}>
                  Playlists added on
                </p>
                <ul className="timeline__stations" aria-labelledby={`${anchor}-added`}>
                  {stations.map((playlist) => (
                    <li key={playlist.playlist.id}>
                      {/* Plain link so the station page loads with the playlist marked as :target. */}
                      <a href={playlist.href}>{playlist.station.station.name}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <SourceList urls={release.sourceUrls} className="timeline__links" />
          </li>
        );
      })}
    </ol>
  );
}
