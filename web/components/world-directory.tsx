import Link from "next/link";
import type { GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import { getWorld } from "@/lib/worlds";
import { StationLogo } from "./station-logo";
import { WorldScene } from "./world-scenes";
import { TunePreset } from "./tune-preset";

export function WorldDirectory({ games }: { games: GameView[] }) {
  return (
    <section id="games" className="world-directory" aria-labelledby="preset-heading">
      <h2 id="preset-heading" className="section-title">Browse by game</h2>
      <ul className="world-previews">
        {games.map((game) => {
          const { city, era } = getWorld(game.slug);
          const stations = game.stations.filter((view) => view.trackCount > 0).slice(0, 3);
          return (
            <li key={game.slug} className="world-preview" data-game={game.slug}>
              <Link href={game.href} className="world-preview__portal">
                <WorldScene world={game.slug} variant="card" />
                <span className="world-preview__title">
                  <strong>{game.shortName}</strong>
                  <span>{city} · {era} · {plural(game.stations.length, "station")}</span>
                </span>
              </Link>
              <ul className="world-preview__stations" aria-label={`Stations in ${game.shortName}`}>
                {stations.map(({ station, href, slug, logo }) => (
                  <li key={href}>
                    <Link href={href}>
                      <StationLogo logo={logo} name={station.name} slug={slug} kind={station.kind} musicStyle={station.musicStyle} size="sm" />
                      {station.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function WorldPresets({ game }: { game: GameView }) {
  return (
    <ul className="world-presets">
      {game.stations.map(({ station, slug, href, logo, trackCount, playlists, modeNames }) => (
        <li className="world-preset" key={href}>
          <Link href={href} className="world-preset__station">
            <StationLogo logo={logo} name={station.name} slug={slug} kind={station.kind} musicStyle={station.musicStyle} size="md" />
            <span>
              <strong>{station.name}</strong>
              <span>{station.musicStyle}</span>
            </span>
          </Link>
          <div className="world-preset__meta">
            <span>{trackCount ? `${plural(trackCount, "track")} · ${plural(playlists.length, "setlist")}` : "No documented tracks"}{modeNames.length < game.game.modes.length ? ` · ${modeNames.join(" / ")}` : ""}</span>
            <TunePreset href={href} name={station.name} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BrowseGames({ games }: { games: GameView[] }) {
  return (
    <nav aria-labelledby="browse-heading" className="browse">
      <h2 id="browse-heading" className="side-title">Browse by game</h2>
      <ul>
        {games.map((game) => (
          <li key={game.slug}>
            <Link href={game.href}>
              <WorldScene world={game.slug} variant="card" />
              <span>
                {game.shortName}
                <span className="browse__meta">{game.launchYear} · {plural(game.stations.length, "station")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
