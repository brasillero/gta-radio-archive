import type { PlaylistView } from "@/lib/catalog.server";
import { formatDate, formatList, plural, UNDATED_LABEL } from "@/lib/format";
import { SourceList } from "./source-list";

export function PlaylistSection({ view }: { view: PlaylistView }) {
  const { playlist, release, tracks } = view;
  const date = release.release.date;
  const hasNotes = tracks.some((track) => track.appearance.notes);
  return (
    <section id={view.anchor} className="playlist" aria-labelledby={`${view.anchor}-heading`}>
      <header className="playlist__header">
        <div className="playlist__title-row">
          <h2 id={`${view.anchor}-heading`} className="playlist__title">
            <span className="playlist__label">{playlist.label}</span>
            {view.subtitle ? <span className="playlist__mix">{view.subtitle}</span> : null}
          </h2>
          <span className="playlist__count" aria-hidden="true">
            {plural(tracks.length, "track")}
          </span>
        </div>
        <dl className="playlist__meta">
          <div>
            <dt>Release</dt>
            <dd>
              {date ? <time dateTime={date}>{formatDate(date)}</time> : UNDATED_LABEL},{" "}
              {/* A plain link: the game page loads with the release marked as :target. */}
              <a href={release.href}>{release.release.name}</a>
            </dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>{release.release.scope}</dd>
          </div>
          <div>
            <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
            <dd>{formatList(view.modeNames)}</dd>
          </div>
        </dl>
      </header>

      <ol className={hasNotes ? "tracklist" : "tracklist tracklist--no-notes"}>
        {tracks.map(({ appearance, recording, anchor }) => (
          <li key={anchor} id={anchor} className="track">
            <span className="track__position" aria-hidden="true">
              {appearance.position}
            </span>
            <div className="track__main">
              <p className="track__title">
                <span className="visually-hidden">{appearance.position}. </span>
                {recording.title}
              </p>
              <p className="track__artist">{recording.artistCredit}</p>
            </div>
            {appearance.notes ? <p className="track__notes">{appearance.notes}</p> : null}
            <p className="track__action">
              {appearance.spotifyUrl ? (
                <a
                  href={appearance.spotifyUrl}
                  rel="external noreferrer"
                  className="spotify-pill"
                  aria-label={`Open on Spotify: ${recording.title} by ${recording.artistCredit}`}
                >
                  <svg className="spotify-pill__icon" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" focusable="false">
                    <polygon points="2,1 11,6 2,11" fill="currentColor" />
                  </svg>
                  <span>Open on Spotify</span>
                </a>
              ) : (
                <span className="track__no-link">No Spotify link.</span>
              )}
            </p>
          </li>
        ))}
      </ol>

      <SourceList urls={view.sourceUrls} className="playlist__sources" />
    </section>
  );
}
