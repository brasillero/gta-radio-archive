import Link from "next/link";
import { FrequencyDial } from "@/components/broadcast-graphics";
import { StationMark } from "@/components/station-mark";
import type { GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import styles from "./preset-bank.module.css";

/**
 * The home page's car-radio preset bank: sculpted head-unit housing, illuminated FM scale,
 * and five tactile gold keys in launch order. On wide screens each key anchors a station column.
 */
export function PresetBank({ games }: { games: GameView[] }) {
  return (
    <div className={styles.bank}>
      <nav aria-labelledby="preset-heading" className={styles.chassis}>
        <h2 id="preset-heading" className="visually-hidden">
          Games
        </h2>
        <div className={styles.dialSlot}>
          <FrequencyDial />
        </div>
        <ol className={styles.housing}>
          {games.map((game, index) => (
            <li key={game.slug} className={styles.slot}>
              <Link prefetch={false} href={game.href} className={styles.key}>
                <span className={styles.keyHead}>
                  <span className={styles.presetIndex} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className={styles.year}>{game.launchYear}</span>
                </span>
                <span className={styles.name}>
                  {game.title.series ? <span className={styles.series}>{game.title.series} </span> : null}
                  <span className={styles.distinct}>{game.title.distinct}</span>
                </span>
                <span className={styles.keyFoot} aria-hidden="true">
                  <span>{plural(game.stations.length, "station")}</span>
                </span>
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
