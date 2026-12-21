import "server-only";
import type { GameView, StationView } from "@/lib/catalog.server";
import { initialRadioTracks } from "@/lib/radio.server";
import { WorldScene } from "./world-scenes";
import { stationCode, stationFrequency } from "@/lib/station-code";
import { Tuner, type TunerBand } from "./tuner";

const FAVORITES: Readonly<Record<string, string>> = {
  "gta-iii": "head-radio",
  "gta-vice-city": "flash-fm",
  "gta-san-andreas": "radio-los-santos",
  "gta-iv": "the-beat-102-7",
  "gta-v": "radio-los-santos",
  "gta-vi": "flash-fm",
};

// Keep the most recognizable presets in reach, then follow the radio dial.
const LOS_SANTOS = ["radio-los-santos", "non-stop-pop-fm", "los-santos-rock-radio", "west-coast-classics",
  "radio-mirror-park", "channel-x", "rebel-radio", "space-103-2"];

function bandFor(game: GameView, current?: StationView): TunerBand {
  function order(station: StationView) {
    if (station.slug === FAVORITES[game.slug]) return -100;
    const preset = game.slug === "gta-v" ? LOS_SANTOS.indexOf(station.slug) : -1;
    return preset >= 0 ? preset : stationFrequency(station.station.name) ?? Infinity;
  }
  const stations = [...game.stations].sort((a, b) => order(a) - order(b));
  const favorite = current?.slug ?? FAVORITES[game.slug];

  return {
    id: game.slug,
    name: game.game.name,
    shortName: game.shortName.replace(/^GTA /, ""),
    href: game.href,
    defaultStation: Math.max(0, stations.findIndex((station) => station.slug === favorite)),
    stations: stations.map((view) => {
      const { station } = view;
      const mark = stationCode(station.name);
      return {
        href: view.href,
        name: station.name,
        logo: view.logo,
        musicStyle: station.musicStyle,
        host: station.hostOrDj,
        count: view.trackCount,
        kind: station.kind,
        code: mark.code,
        isFrequency: mark.isFrequency,
        tracks: initialRadioTracks(view),
      };
    }),
  };
}

export function RadioReceiver({ games, current }: { games: GameView[]; current?: StationView }) {
  const bands = games.map((game) => bandFor(game, current));
  const defaultBand = Math.max(0, bands.findIndex((band) => band.id === "gta-v"));
  return <Tuner key={current?.href ?? bands[0]?.href} bands={bands} defaultBand={defaultBand} currentHref={current?.href}
    scenes={games.length > 1 ? games.map((game, index) => (
      <WorldScene key={game.slug} world={game.slug} variant="horizon" eager={index === defaultBand} />
    )) : undefined}
  />;
}
