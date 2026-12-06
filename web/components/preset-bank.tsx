import Link from "next/link";
import { StationMark } from "@/components/station-mark";
import type { GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import styles from "./preset-bank.module.css";

const SCALE_LABELS = [88, 92, 96, 100, 104, 108];

/**
 * The home page's car-radio preset bank: a head unit with an FM tuning window and five gold keys
 * in launch order. The window has one mark per key; its needle rests between presets and moves to
 * the mark of the key under the pointer or keyboard focus (CSS only, see the module). On wide
 * screens the window runs above the keys and each key heads a column of that game's stations;
 * on narrow screens it is a rail beside the stacked keys.
 */
export function PresetBank({ games }: { games: GameView[] }) {
  return (
    <div className={styles.bank}>
      <nav aria-labelledby="preset-heading" className={styles.console}>
        <h2 id="preset-heading" className="visually-hidden">
          Games
        </h2>
        <div className={styles.window} aria-hidden="true">
          <div className={styles.labels}>
            {SCALE_LABELS.map((label) => (
              <span key={label} style={{ left: `${((label - 88) / 20) * 100}%` }}>
                {label}
              </span>
            ))}
          </div>
          <div className={styles.ticks} />
          {games.map((game) => (
            <span key={game.slug} className={styles.mark} />
          ))}
          <span className={styles.needle} />
        </div>
        <ol className={styles.housing}>
          {games.map((game, index) => (
            <li key={game.slug} className={styles.slot}>
              <Link prefetch={false} href={game.href} className={styles.key}>
                <span className={styles.presetIndex} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.name}>
                  {game.title.series ? <span className={styles.series}>{game.title.series} </span> : null}
                  <span className={styles.distinct}>{game.title.distinct}</span>
                </span>
                <span className={styles.year}>{game.launchYear}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <section aria-labelledby="roll-heading" className={styles.roll}>
        <h2 id="roll-heading" className="visually-hidden">
          Stations by game
        </h2>
        {games.map((game, index) => (
          <div key={game.slug} className={styles.column}>
            <div className={styles.columnTop}>
              <span className={styles.columnIndex} aria-hidden="true">
                {index + 1}
              </span>
              <h3 className={styles.columnHeading}>
                <span className="visually-hidden">{game.game.name}: </span>
                {plural(game.stations.length, "station")}
              </h3>
            </div>
            <ul className={styles.stations}>
              {game.stations.map((station) => (
                <li key={station.slug} className={styles.stationRow}>
                  <Link href={station.href} className={styles.station} prefetch={false}>
                    <StationMark
                      name={station.station.name}
                      slug={station.slug}
                      kind={station.station.kind}
                      musicStyle={station.station.musicStyle}
                      size="sm"
                    />
                    <span className={styles.stationName}>{station.station.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
