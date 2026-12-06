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

/**
 * A short name for a game mode in the directory: "GTA IV Story Mode" gives "Story Mode"; a name of
 * three or more words gives its initials, with "of" kept lowercase ("The Ballad of Gay Tony" gives
 * "TBoGT", "Episodes from Liberty City" gives "EFLC"); shorter names stay whole ("GTA Online").
 */
export function modeAbbreviation(name: string): string {
  if (/Story Mode$/.test(name)) return "Story Mode";
  const words = name.split(/\s+/);
  if (words.length < 3) return name;
  return words.map((word) => (word === "of" ? "o" : (word[0] ?? "").toUpperCase())).join("");
}

/** Share of a game's stations that must play in the same modes for those modes to count as the default. */
const DEFAULT_MODES_SHARE = 0.6;

export interface DefaultModes {
  key: string;
  names: string[];
  count: number;
}

const modesKey = (station: StationView) => station.station.modeIds.join(",");

/**
 * The mode combination most of a game's stations share (GTA V: Story Mode and GTA Online for 22 of
 * 27), or null when no combination covers at least 60% of them or the game has a single mode.
 * The directory states the default once and marks only the stations that differ.
 */
export function defaultModes(game: GameView): DefaultModes | null {
  if (game.game.modes.length < 2) return null;
  const counts = new Map<string, { station: StationView; count: number }>();
  for (const station of game.stations) {
    const key = modesKey(station);
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { station, count: 1 });
  }
  const top = [...counts.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  if (!top || top[1].count < game.stations.length * DEFAULT_MODES_SHARE) return null;
  return { key: top[0], names: top[1].station.modeNames, count: top[1].count };
}

/** "GTA Online only" when a station plays in one of the default modes, else its own list. */
function modesTag(station: StationView, defaults: DefaultModes): string {
  const [only] = station.modeNames;
  if (station.modeNames.length === 1 && only && defaults.names.includes(only)) return `${only} only`;
  return formatList(station.modeNames);
}

export function StationDirectory({ game }: { game: GameView }) {
  const defaults = defaultModes(game);
  // A modes column only when the modes really vary; otherwise exceptions are tagged by the name.
  const showModes = game.game.modes.length > 1 && defaults === null;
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
            <div className="directory__station">
              <Link href={station.href} className="directory__name" prefetch={false}>
                <StationMark
                  name={station.station.name}
                  slug={station.slug}
                  kind={station.station.kind}
                  musicStyle={station.station.musicStyle}
                  size="md"
                />
                <span className="directory__title-text">{station.station.name}</span>
                {defaults && modesKey(station) !== defaults.key ? (
                  <span className="mode-tag">
                    <span className="visually-hidden">, </span>
                    {modesTag(station, defaults)}
                  </span>
                ) : null}
              </Link>
            </div>
            <p className="directory__style">{station.station.musicStyle}</p>
            <div className="directory__facts">
              {showModes ? (
                <p className="directory__meta directory__modes">
                  {station.modeNames.map((name) => (
                    <span key={name} className="mode-chip" title={name}>
                      <span aria-hidden="true">{modeAbbreviation(name)}</span>
                      <span className="visually-hidden">{name}</span>
                    </span>
                  ))}
                </p>
              ) : null}
              <p className="directory__meta directory__count">{stationSummary(station)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
