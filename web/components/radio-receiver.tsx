import "server-only";
import type { GameView, StationView } from "@/lib/catalog.server";
import { initialRadioTracks } from "@/lib/radio.server";
import { stationCode, stationFrequency } from "@/lib/station-code";
import { Tuner, type TunerBand } from "./tuner";

const FAVORITES: Readonly<Record<string, string>> = {
  "gta-iii": "head-radio",
  "gta-vice-city": "flash-fm",
  "gta-san-andreas": "radio-los-santos",
  "gta-iv": "the-beat-102-7",
  "gta-v": "non-stop-pop-fm",
  "gta-vi": "flash-fm",
};

function bandFor(game: GameView, current?: StationView): TunerBand {
  const stations = [...game.stations].sort((a, b) =>
    (stationFrequency(a.station.name) ?? Infinity) - (stationFrequency(b.station.name) ?? Infinity),
  );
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
  const defaultBand = Math.max(0, bands.findIndex((band) => band.id === "gta-iv"));
  return <Tuner key={current?.href ?? bands[0]?.href} bands={bands} defaultBand={defaultBand} currentHref={current?.href} />;
}
