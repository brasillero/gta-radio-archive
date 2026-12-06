import Link from "next/link";
import { StationMark } from "@/components/station-mark";
import type { GameView, StationView } from "@/lib/catalog.server";
import { formatList, plural } from "@/lib/format";

export function stationSummary(station: StationView): string {
  if (station.playlists.length > 0) {
    return `${plural(station.playlists.length, "playlist")}, ${plural(station.trackCount, "track")}`;
  }
  if (station.station.kind === "custom") return "Plays music you add to the game";
  return "No tracklist documented";
}

export function StationDirectory({ game }: { game: GameView }) {
  const showModes = game.game.modes.length > 1;
  return (
    <div className={showModes ? "directory-wrap directory-wrap--modes" : "directory-wrap"}>
      <div className="directory__head" aria-hidden="true">
        <span>Station</span>
        <span>Music style</span>
        {showModes ? <span>Modes</span> : null}
        <span className="directory__head-count">Catalog</span>
      </div>
      <ul className={showModes ? "directory directory--modes" : "directory"}>
        {game.stations.map((station) => (
          <li key={station.slug} className="directory__item">
            <Link href={station.href} className="directory__name" prefetch={false}>
              <StationMark
                name={station.station.name}
                slug={station.slug}
                kind={station.station.kind}
                musicStyle={station.station.musicStyle}
                size="md"
              />
              <span className="directory__title-text">{station.station.name}</span>
            </Link>
            <p className="directory__style">{station.station.musicStyle}</p>
            <div className="directory__facts">
              {showModes ? <p className="directory__meta">{formatList(station.modeNames)}</p> : null}
              <p className="directory__meta directory__count">{stationSummary(station)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
