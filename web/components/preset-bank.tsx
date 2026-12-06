import { StationMark } from "@/components/station-mark";
import type { GameView } from "@/lib/catalog.server";
import { plural } from "@/lib/format";
import styles from "./preset-bank.module.css";

/** The complete station directory stays available independently of the receiver. */
export function PresetBank({ games }: { games: GameView[] }) {
  return (
    <section aria-labelledby="preset-heading" className={styles.bank}>
      <h2 id="preset-heading" className="section-title">Stations by game</h2>
      <div className={styles.roll}>
        {games.map((game) => (
          <div key={game.slug} className={styles.column} data-game={game.slug}>
            <h3 className={styles.columnHeading}>
              <a href={game.href} className={styles.game}>
                {game.title.series ? <span className={styles.series}>{game.title.series}</span> : null}
                <span className={styles.distinct}>{game.title.distinct}</span>
              </a>
            </h3>
            <p className={styles.count}>{game.launchYear} / {plural(game.stations.length, "station")}</p>
            <ul className={styles.stations}>
              {game.stations.map((station) => (
                <li key={station.slug}>
                  <a href={station.href} className={styles.station}>
                    <StationMark
                      name={station.station.name}
                      slug={station.slug}
                      kind={station.station.kind}
                      musicStyle={station.station.musicStyle}
                      size="sm"
                    />
                    <span>{station.station.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
