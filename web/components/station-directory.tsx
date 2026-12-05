import Link from "next/link";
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
    <ul className={showModes ? "directory directory--modes" : "directory"}>
      {game.stations.map((station) => (
        <li key={station.slug} className="directory__item">
          <Link href={station.href} className="directory__name" prefetch={false}>
            {station.station.name}
          </Link>
          <p className="directory__style">{station.station.musicStyle}</p>
          {showModes ? <p className="directory__meta">{formatList(station.modeNames)}</p> : null}
          <p className="directory__meta directory__count">{stationSummary(station)}</p>
        </li>
      ))}
    </ul>
  );
}
