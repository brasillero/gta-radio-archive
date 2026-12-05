import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveHeader } from "@/components/archive-header";
import { PlaylistSection } from "@/components/playlist-section";
import { stationSummary } from "@/components/station-directory";
import { getArchive, getStation, type PlaylistView } from "@/lib/catalog.server";
import { formatDate, formatList, sourceLinks } from "@/lib/format";

export const dynamicParams = false;

interface StationPageProps {
  params: Promise<{ game: string; station: string }>;
}

export function generateStaticParams() {
  return getArchive().games.flatMap((game) =>
    game.stations.map((station) => ({ game: game.slug, station: station.slug })),
  );
}

export async function generateMetadata({ params }: StationPageProps): Promise<Metadata> {
  const { game, station } = await params;
  const view = getStation(game, station);
  if (!view) return {};
  return {
    title: `${view.station.name}, ${view.game.game.name}`,
    description: `${view.station.name} in ${view.game.game.name}: ${view.station.musicStyle}. ${stationSummary(view)}.`,
  };
}

function navWhen(playlist: PlaylistView, multiMode: boolean): string {
  const date = formatDate(playlist.release.release.date);
  if (!multiMode) return date;
  const modes = formatList(playlist.modeNames);
  return playlist.release.release.date ? `${date} in ${modes}` : `${date}, ${modes}`;
}

export default async function StationPage({ params }: StationPageProps) {
  const { game: gameSlug, station: stationSlug } = await params;
  const view = getStation(gameSlug, stationSlug);
  if (!view) notFound();

  const { station, game, playlists } = view;
  const multiMode = game.game.modes.length > 1;
  const sources = sourceLinks(station.sourceUrls);
  const caveat = playlists.length > 0 ? game.playbackCaveat : null;

  return (
    <>
      <ArchiveHeader currentGame={game.slug} />
      <main id="main" tabIndex={-1} className="shell page">
        <div className="page-intro">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href={game.href}>{game.game.name}</Link>
          </nav>
          <h1 className="page-title">{station.name}</h1>
          <p className="lede">{station.musicStyle}</p>
          <dl className="facts">
            {station.hostOrDj ? (
              <div>
                <dt>Hosts and DJs</dt>
                <dd className="facts__multiline">{station.hostOrDj}</dd>
              </div>
            ) : null}
            <div>
              <dt>{view.modeNames.length === 1 ? "Mode" : "Modes"}</dt>
              <dd>{formatList(view.modeNames)}</dd>
            </div>
            <div>
              <dt>{sources.length === 1 ? "Station source" : "Station sources"}</dt>
              <dd>
                {sources.map((source, index) => (
                  <span key={source.href}>
                    {index > 0 ? ", " : null}
                    <a href={source.href} rel="external noreferrer">
                      {source.label}
                    </a>
                  </span>
                ))}
              </dd>
            </div>
          </dl>
          {station.notes ? <p className="station-notes">{station.notes}</p> : null}
        </div>

        <div
          className={
            playlists.length === 0
              ? "split split--untracked"
              : playlists.length > 1
                ? "split split--station"
                : "split split--station split--no-nav"
          }
        >
          {playlists.length > 1 ? (
            <nav aria-labelledby="playlists-heading" className="split__nav playlist-nav">
              <h2 id="playlists-heading" className="side-title">
                Playlists
              </h2>
              {caveat ? <p className="caveat">{caveat}</p> : null}
              <ol>
                {playlists.map((playlist) => (
                  <li key={playlist.playlist.id}>
                    <a href={`#${playlist.anchor}`}>
                      <span className="playlist-nav__name">{playlist.navName}</span>
                      {playlist.mixCredit ? <span className="playlist-nav__meta">{playlist.playlist.label}</span> : null}
                      <span className="playlist-nav__meta">{navWhen(playlist, multiMode)}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}

          <div className="split__main">
            {playlists.length === 0 ? (
              <div className="empty-note">
                <p className="empty-note__text">
                  {station.kind === "custom"
                    ? "This station plays music you add to the game."
                    : "No tracklist is documented for this station."}
                </p>
              </div>
            ) : (
              <>
                {caveat && playlists.length === 1 ? <p className="caveat">{caveat}</p> : null}
                {playlists.map((playlist) => (
                  <PlaylistSection key={playlist.playlist.id} view={playlist} />
                ))}
              </>
            )}
          </div>

          <nav aria-labelledby="game-stations-heading" className="split__stations station-nav">
            <h2 id="game-stations-heading" className="side-title">
              Stations in {game.shortName}
            </h2>
            <ul>
              {game.stations.map((other) => (
                <li key={other.slug}>
                  <Link href={other.href} aria-current={other.slug === view.slug ? "page" : undefined}>
                    {other.station.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </main>
    </>
  );
}
