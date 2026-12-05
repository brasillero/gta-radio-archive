import Link from "next/link";
import type { GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import styles from "./preset-bank.module.css";

/**
 * The home page's car-radio preset bank: one housing, five keys in launch order.
 * On wide screens each key heads a column listing that game's stations.
 */
export function PresetBank({ games }: { games: GameView[] }) {
  return (
    <div className={styles.bank}>
      <nav aria-labelledby="preset-heading">
        <h2 id="preset-heading" className="visually-hidden">
          Games
        </h2>
        <ol className={styles.housing}>
          {games.map((game) => (
            <li key={game.slug} className={styles.slot}>
              <Link prefetch={false} href={game.href} className={styles.key}>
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
        {games.map((game) => (
          <div key={game.slug} className={styles.column}>
            <h3 className={styles.columnHeading}>
              <span className="visually-hidden">{game.game.name}: </span>
              {plural(game.stations.length, "station")}
            </h3>
            <ul className={styles.stations}>
              {game.stations.map((station) => (
                <li key={station.slug}>
                  <Link href={station.href} className={styles.station} prefetch={false}>
                    {station.station.name}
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
