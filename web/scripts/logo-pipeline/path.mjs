// Shortens SVG path data and point lists by rounding coordinates to a fixed number of decimals.
//
// Relative commands are rounded without drift: every point is first made absolute at full
// precision and rounded there, and each relative value is re-derived from the rounded points,
// so the error of any point stays within half a unit of the last decimal however long the path.
// Path data that doesn't parse is returned unchanged.

const ARGUMENTS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/;

function tokenize(d) {
  const commands = [];
  let at = 0;
  let current = null;
  const skip = () => {
    while (at < d.length && /[\s,]/.test(d[at])) at += 1;
  };
  for (;;) {
    skip();
    if (at >= d.length) break;
    if (/[MLHVCSQTAZmlhvcsqtaz]/.test(d[at])) {
      current = { letter: d[at], args: [] };
      commands.push(current);
      at += 1;
      continue;
    }
    if (!current) return null;
    const upper = current.letter.toUpperCase();
    const count = ARGUMENTS[upper];
    if (count === 0) return null;
    // Arc flags are single characters and may be written without separators ("a5 5 0 011 1").
    const position = current.args.length % count;
    if (upper === "A" && (position === 3 || position === 4)) {
      if (d[at] !== "0" && d[at] !== "1") return null;
      current.args.push(Number(d[at]));
      at += 1;
      continue;
    }
    const match = NUMBER.exec(d.slice(at, at + 40));
    if (!match) return null;
    current.args.push(Number(match[0]));
    at += match[0].length;
  }
  for (const command of commands) {
    const count = ARGUMENTS[command.letter.toUpperCase()];
    if (count === 0 ? command.args.length : command.args.length === 0 || command.args.length % count) return null;
  }
  return commands;
}

function formatter(decimals) {
  const factor = 10 ** decimals;
  const round = (value) => Math.round(value * factor) / factor;
  const format = (value) => {
    let text = round(value).toFixed(decimals);
    if (decimals) text = text.replace(/0+$/, "").replace(/\.$/, "");
    if (text === "-0") text = "0";
    return text.replace(/^(-?)0\./, "$1.");
  };
  return { round, format };
}

/** Joins numbers with the fewest separators: none before a minus sign or after a fraction's leading dot. */
function joinNumbers(texts) {
  let out = "";
  let previous = "";
  for (const text of texts) {
    if (!out || text.startsWith("-") || (text.startsWith(".") && previous.includes("."))) out += text;
    else out += ` ${text}`;
    previous = text;
  }
  return out;
}

export function minifyPath(d, decimals) {
  const commands = tokenize(d);
  if (!commands) return d;
  const { round, format } = formatter(decimals);
  let x = 0, y = 0, startX = 0, startY = 0;
  // The pen in rounded coordinates, which relative output is measured from.
  let rx = 0, ry = 0, rStartX = 0, rStartY = 0;
  let out = "";
  for (const { letter, args } of commands) {
    const upper = letter.toUpperCase();
    const relative = letter !== upper;
    if (upper === "Z") {
      x = startX; y = startY; rx = rStartX; ry = rStartY;
      out += letter;
      continue;
    }
    const count = ARGUMENTS[upper];
    const texts = [];
    for (let i = 0; i < args.length; i += count) {
      const group = args.slice(i, i + count);
      const baseX = x, baseY = y, rBaseX = rx, rBaseY = ry;
      const absX = (value) => (relative ? baseX + value : value);
      const absY = (value) => (relative ? baseY + value : value);
      const emitX = (abs) => format(relative ? round(abs) - rBaseX : round(abs));
      const emitY = (abs) => format(relative ? round(abs) - rBaseY : round(abs));
      if (upper === "H") {
        x = absX(group[0]);
        texts.push(emitX(x));
      } else if (upper === "V") {
        y = absY(group[0]);
        texts.push(emitY(y));
      } else if (upper === "A") {
        const [radiusX, radiusY, rotation, large, sweep, ex, ey] = group;
        x = absX(ex); y = absY(ey);
        texts.push(format(radiusX), format(radiusY), format(rotation), String(large), String(sweep), emitX(x), emitY(y));
      } else {
        for (let j = 0; j < count; j += 2) {
          const px = absX(group[j]);
          const py = absY(group[j + 1]);
          texts.push(emitX(px), emitY(py));
          if (j === count - 2) { x = px; y = py; }
        }
      }
      rx = round(x); ry = round(y);
      // A moveto starts a subpath; its extra pairs are linetos from the same rounded pen.
      if (upper === "M" && i === 0) { startX = x; startY = y; rStartX = rx; rStartY = ry; }
    }
    // Arc flags must stay separate tokens from the numbers around them.
    out += letter + (upper === "A" ? texts.join(" ").replace(/ -/g, "-") : joinNumbers(texts));
  }
  return out;
}

export function minifyPoints(points, decimals) {
  const values = points.trim().split(/[\s,]+/).filter(Boolean);
  if (values.length % 2 || values.some((value) => !NUMBER.test(value) || NUMBER.exec(value)[0] !== value)) return points;
  const { format } = formatter(decimals);
  return values.map((value) => format(Number(value))).join(" ");
}

/** Decimals that keep coordinates within 1/10000 of the drawing's larger side. */
export function decimalsFor(size) {
  return Math.max(0, Math.ceil(Math.log10(10000 / size)));
}
