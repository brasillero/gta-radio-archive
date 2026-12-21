import "server-only";
import { join } from "node:path";
import { loadSync } from "opentype.js";
import sharp, { type OverlayOptions } from "sharp";
import { getArchive, type StationView } from "./catalog.server";
import { plural } from "./format";
import { getGameArt } from "./game-art.server";
import type { ArchivePage } from "./pages.server";
import { CARD_HEIGHT as height, CARD_WIDTH as width, gameLabel } from "./seo";
import { stationCode } from "./station-code";

// Convert the archive's display type to paths. Builders need no system fonts.
const font = loadSync(join(process.cwd(), "node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff"));
const gold = "#ffbf39";
const white = "#faf9f7";

function text(label: string, x: number, y: number, size: number, color = white) {
  return `<path fill="${color}" d="${font.getPath(label, x, y, size).toPathData(1)}"/>`;
}

function headline(label: string, maxWidth: number) {
  const title = label.toUpperCase();
  const words = title.split(" ");
  const measure = (s: string) => font.getAdvanceWidth(s, 100);
  let lines = [title];
  let longest = measure(title);
  if (longest > maxWidth) {
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const length = Math.max(...pair.map(measure));
      if (length < longest) {
        lines = pair;
        longest = length;
      }
    }
  }
  const size = Math.min(132, 100 * maxWidth / longest);
  return lines.map((line, i) => text(line, 68, 306 + (i - (lines.length - 1) / 2 + .35) * size, size)).join("");
}

function emblem(x: number, y: number, scale: number) {
  return `<path transform="translate(${x} ${y}) scale(${scale}) skewX(-9)" stroke="${gold}" stroke-width="4.4" d="M4 13v8m7-13v18m7-24v30m7-23v16m7-13v10"/>`;
}

function record(station?: StationView) {
  const plate = station?.logo?.plate === "light" ? white : "#101113";
  const code = station && !station.logo ? stationCode(station.station.name).code : "";
  const center = code ? text(code, -font.getAdvanceWidth(code, 74) / 2, 26, 74, gold) : !station ? emblem(-60, -68, 4) : "";
  const grooves = Array.from({ length: 21 }, (_, i) =>
    `<circle r="${149 + i * 3}" fill="none" stroke="#fff" stroke-opacity=".1"/>`).join("");
  return `<g transform="translate(922 313)">
    <circle r="218" fill="#070709" stroke="#ffffff" stroke-opacity=".4"/>
    <circle r="212" fill="url(#vinyl)"/>${grooves}
    <circle r="142" fill="#060609" stroke="#555"/>
    <circle r="135" fill="${plate}"/>${center}
  </g>`;
}

function copy(page: ArchivePage) {
  if (page.kind === "station") {
    const { station } = page;
    return {
      label: gameLabel(page.game),
      title: station.station.name,
      detail: station.trackCount
        ? `${plural(station.trackCount, "track")}  ·  ${plural(station.playlists.length, "playlist")}`
        : station.station.kind === "custom" ? "Player-selected music" : "Talk radio",
    };
  }
  if (page.kind === "game") {
    return {
      label: "Radio stations & soundtrack",
      title: gameLabel(page.game),
      detail: `${plural(page.game.stations.length, "station")}  ·  ${plural(page.game.trackCount, "track")}`,
    };
  }
  const { games } = getArchive();
  const stations = games.reduce((sum, game) => sum + game.stations.length, 0);
  return page.kind === "home"
    ? { label: "", title: "GTA RADIO", detail: `${plural(stations, "station")}  ·  ${plural(games.length, "game")}` }
    : { label: "Track search", title: "Find a song", detail: "Search by title or artist" };
}

export async function renderCard(page: ArchivePage) {
  const art = getGameArt("game" in page ? page.game.slug : "gta-v");
  const background = art
    ? sharp(join(process.cwd(), "public", art.src)).resize(width, height)
    : sharp({ create: { width, height, channels: 3, background: "#101113" } });
  const station = page.kind === "station" ? page.station : undefined;
  const { label, title, detail } = copy(page);
  const heading = page.kind === "home"
    ? emblem(78, 80, 2) + text(title, 68, 290, 155) + text("ARCHIVE", 68, 424, 166, gold)
    : emblem(76, 60, 1.2) + text("GTA RADIO ARCHIVE", 128, 96, 39) +
      text(label.toUpperCase(), 72, 174, 38, gold) + headline(title, page.kind === "game" ? 860 : 594);
  const scale = Array.from({ length: 97 }, (_, i) =>
    `<path d="M${72 + i * 11} 567v-${i % 8 === 0 ? 25 : 11}" stroke="white" stroke-opacity=".65" stroke-width="2"/>`).join("");
  const overlay = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="shade">
        <stop stop-color="#08090c" stop-opacity=".98"/>
        <stop offset=".46" stop-color="#08090c" stop-opacity=".79"/>
        <stop offset="1" stop-color="#08090c" stop-opacity=".12"/>
      </linearGradient>
      <linearGradient id="vinyl" x2="100%" y2="70%">
        <stop stop-color="#09090c"/><stop offset=".28" stop-color="#47474c"/>
        <stop offset=".45" stop-color="#09090c"/><stop offset=".68" stop-color="#38383c"/>
        <stop offset="1" stop-color="#09090c"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#shade)"/>
    ${heading}${text(detail, 72, 493, 43)}
    ${page.kind === "game" ? "" : record(station)}
    ${scale}<path d="M336 531v43" stroke="${gold}" stroke-width="6"/>
  </svg>`);
  const layers: OverlayOptions[] = [{ input: overlay }];
  if (station?.logo) {
    const input = await sharp(join(process.cwd(), "public", station.logo.src))
      .resize(192, 192, { fit: "contain", background: "transparent" }).png().toBuffer();
    layers.push({ input, left: 826, top: 217 });
  }
  return background.composite(layers).jpeg({ quality: 87 }).toBuffer();
}
