import Link from "next/link";
import type { PlaylistView } from "@/lib/catalog.server";
import { formatDate, formatList, UNDATED_LABEL } from "@/lib/format";
import { SourceList } from "./source-list";

export function PlaylistSection({ view, headingLevel = 2 }: { view: PlaylistView; headingLevel?: 2 | 3 }) {
  const { playlist, release, tracks } = view;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const date = release.release.date;
  return (
    <section id={view.anchor} className="playlist" aria-labelledby={`${view.anchor}-heading`}>
      <header className="playlist__header">
        <Heading id={`${view.anchor}-heading`} className="playlist__title">
          <span className="playlist__label">{playlist.label}</span>
          {view.mixCredit ? <span className="playlist__mix">{view.mixCredit}</span> : null}
        </Heading>
        <dl className="playlist__meta">
          <div>
            <dt>Release</dt>
            <dd>
              {date ? <time dateTime={date}>{formatDate(date)}</time> : UNDATED_LABEL},{" "}
              <Link href={release.href}>{release.release.name}</Link>
            </dd>
          </div>
          <div>
            <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
            <dd>{formatList(view.modeNames)}</dd>
          </div>
        </dl>
      </header>

      <ol className="tracklist">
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
                  aria-label={`Open “${recording.title}” by ${recording.artistCredit} on Spotify`}
                >
                  Open on Spotify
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
