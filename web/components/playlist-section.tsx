import type { PlaylistView } from "@/lib/catalog.server";
import { formatDate, formatList, keepPlatformsTogether, plural, UNDATED_LABEL } from "@/lib/format";
import { SourceList } from "./source-list";
import { NoteText } from "./note-text";

/** `showModes` is false when the playlist plays in exactly the station's modes, which the banner states. */
export function PlaylistSection({ view, showModes }: { view: PlaylistView; showModes: boolean }) {
  const { playlist, release, tracks } = view;
  const date = release.release.date;
  const hasNotes = tracks.some((track) => track.appearance.notes);
  const context = `On ${view.station.station.name}, ${playlist.label}${view.subtitle ? `, ${view.subtitle}` : ""}`;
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
            <dd className="playlist__release">
              {date ? <time dateTime={date}>{formatDate(date)}</time> : <span>{UNDATED_LABEL}</span>}
              <span className="playlist__release-sep">, </span>
              {/* A plain link: the game page loads with the release marked as :target. */}
              <a href={release.href}>{keepPlatformsTogether(release.release.name)}</a>
            </dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>{release.release.scope}</dd>
          </div>
          {showModes ? (
            <div>
              <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
              <dd>{formatList(view.modeNames)}</dd>
            </div>
          ) : null}
        </dl>
      </header>

      <ol className={hasNotes ? "tracklist" : "tracklist tracklist--no-notes"}>
        {tracks.map(({ appearance, recording, anchor }) => (
          <li key={anchor} id={anchor} className="track" data-title={recording.title}>
            <div className="track__position">
              <button type="button" className="track__cue js-only" aria-label={`Cue ${recording.title} by ${recording.artistCredit}`}>
                <span aria-hidden="true">{appearance.position}</span>
                <span className="track__levels" aria-hidden="true"><i /><i /><i /></span>
              </button>
              <noscript><span aria-hidden="true">{appearance.position}</span></noscript>
            </div>
            {/* Shown only on the row a link points at (see .track:target), naming where it plays. */}
            <div className="track__main" data-context={context}>
              <p className="track__title">
                <span className="visually-hidden">{appearance.position}. </span>
                {recording.title}
              </p>
              <p className="track__artist">{recording.artistCredit}</p>
            </div>
            {appearance.notes ? <p className="track__notes">
                <NoteText text={appearance.notes} />
              </p> : null}
            <p className="track__action">
              {appearance.spotifyUrl ? (
                <a
                  href={appearance.spotifyUrl}
                  rel="external noreferrer"
                  className="spotify-link"
                  aria-label={`Open on Spotify: ${recording.title} by ${recording.artistCredit}`}
                >
                  <svg className="spotify-link__icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
                    <circle cx="10" cy="10" r="10" fill="currentColor" />
                    <path d="M8 6.2v7.6L14 10z" fill="#FFFFFF" />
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
