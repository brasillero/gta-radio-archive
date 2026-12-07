// A strict PNG decoder and a small encoder, with an area-averaging downscaler. Node built-ins only.
//
// Every downloaded PNG is decoded in full (signature, chunk CRCs, header, palette, image data
// size) and re-encoded from its pixels, so nothing but pixels survives: no text chunks, no
// unknown chunks, no trailing data.

import { crc32, deflateSync, inflateSync, constants as zlibConstants } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_SIDE = 8192;
const MAX_PIXELS = 16_000_000;

export function hasPngSignature(bytes) {
  return bytes.length > SIGNATURE.length && bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE);
}

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };

const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Reverses the scanline filters of one pass in place; returns the unfiltered rows. */
function unfilter(data, offset, width, height, bpp, rowBytes) {
  const out = Buffer.alloc(rowBytes * height);
  let at = offset;
  for (let y = 0; y < height; y += 1) {
    const filter = data[at];
    at += 1;
    const row = y * rowBytes;
    const prior = row - rowBytes;
    for (let x = 0; x < rowBytes; x += 1) {
      const raw = data[at + x];
      const left = x >= bpp ? out[row + x - bpp] : 0;
      const up = y > 0 ? out[prior + x] : 0;
      const upLeft = y > 0 && x >= bpp ? out[prior + x - bpp] : 0;
      let value;
      switch (filter) {
        case 0: value = raw; break;
        case 1: value = raw + left; break;
        case 2: value = raw + up; break;
        case 3: value = raw + ((left + up) >> 1); break;
        case 4: value = raw + paeth(left, up, upLeft); break;
        default: throw new Error(`invalid PNG filter type ${filter}`);
      }
      out[row + x] = value & 0xff;
    }
    at += rowBytes;
  }
  return { rows: out, next: at };
}

function sampleReader(rows, rowBytes, bitDepth) {
  return (y, index) => {
    if (bitDepth === 8) return rows[y * rowBytes + index];
    if (bitDepth === 16) return rows[y * rowBytes + index * 2]; // high byte
    const perByte = 8 / bitDepth;
    const byte = rows[y * rowBytes + Math.floor(index / perByte)];
    const shift = 8 - bitDepth * ((index % perByte) + 1);
    return (byte >> shift) & ((1 << bitDepth) - 1);
  };
}

/**
 * Decodes a PNG to 8-bit RGBA. Throws on anything malformed or unsupported.
 * Returns { width, height, rgba }.
 */
export function decodePng(bytes) {
  if (!hasPngSignature(bytes)) throw new Error("not a PNG (bad signature)");
  let at = SIGNATURE.length;
  let header = null;
  let palette = null;
  let transparency = null;
  const idat = [];
  let ended = false;
  while (at < bytes.length) {
    if (at + 12 > bytes.length) throw new Error("truncated PNG chunk");
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new Error("invalid PNG chunk type");
    if (length > 0x7fffffff || at + 12 + length > bytes.length) throw new Error(`truncated PNG chunk ${type}`);
    const data = bytes.subarray(at + 8, at + 8 + length);
    const crc = bytes.readUInt32BE(at + 8 + length);
    if (crc32(bytes.subarray(at + 4, at + 8 + length)) !== crc) throw new Error(`bad CRC in PNG chunk ${type}`);
    at += 12 + length;
    if (!header && type !== "IHDR") throw new Error("PNG does not start with IHDR");
    switch (type) {
      case "IHDR": {
        if (header || length !== 13) throw new Error("invalid IHDR");
        header = {
          width: data.readUInt32BE(0),
          height: data.readUInt32BE(4),
          bitDepth: data[8],
          colorType: data[9],
          compression: data[10],
          filter: data[11],
          interlace: data[12],
        };
        const { width, height, bitDepth, colorType, compression, filter, interlace } = header;
        if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
          throw new Error(`PNG dimensions ${width}x${height} out of range`);
        }
        if (!DEPTHS[colorType]?.includes(bitDepth)) throw new Error(`unsupported PNG colour type ${colorType}/${bitDepth}`);
        if (compression !== 0 || filter !== 0 || interlace > 1) throw new Error("unsupported PNG compression, filter or interlace method");
        break;
      }
      case "PLTE":
        if (length % 3 !== 0 || length === 0 || length / 3 > 256) throw new Error("invalid PLTE");
        palette = data;
        break;
      case "tRNS":
        transparency = data;
        break;
      case "IDAT":
        idat.push(data);
        break;
      case "IEND":
        ended = true;
        break;
      default:
        // Uppercase first letter marks a critical chunk this decoder does not understand.
        if (type[0] === type[0].toUpperCase()) throw new Error(`unknown critical PNG chunk ${type}`);
    }
    if (ended) break;
  }
  if (!header || !ended || idat.length === 0) throw new Error("PNG is missing IHDR, IDAT or IEND");
  if (at !== bytes.length) throw new Error("data after PNG IEND");

  const { width, height, bitDepth, colorType, interlace } = header;
  if (colorType === 3 && !palette) throw new Error("palette PNG without PLTE");
  const channels = CHANNELS[colorType];
  const bitsPerPixel = channels * bitDepth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const passes = interlace
    ? ADAM7.map(([x0, y0, dx, dy]) => ({
        x0, y0, dx, dy,
        w: Math.max(0, Math.ceil((width - x0) / dx)),
        h: Math.max(0, Math.ceil((height - y0) / dy)),
      }))
    : [{ x0: 0, y0: 0, dx: 1, dy: 1, w: width, h: height }];
  let expected = 0;
  for (const pass of passes) {
    if (pass.w && pass.h) expected += pass.h * (1 + Math.ceil((pass.w * bitsPerPixel) / 8));
  }
  let raw;
  try {
    raw = inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1 });
  } catch (error) {
    throw new Error(`PNG image data does not inflate: ${error.message}`);
  }
  if (raw.length !== expected) throw new Error("PNG image data has the wrong size");

  const rgba = Buffer.alloc(width * height * 4);
  const max = (1 << Math.min(bitDepth, 8)) - 1;
  const scale = (value) => (bitDepth >= 8 ? value : Math.round((value * 255) / max));
  const transparentGray = colorType === 0 && transparency?.length >= 2 ? transparency.readUInt16BE(0) : null;
  const transparentRgb = colorType === 2 && transparency?.length >= 6
    ? [transparency.readUInt16BE(0), transparency.readUInt16BE(2), transparency.readUInt16BE(4)]
    : null;
  const fullSample = (rows, rowBytes, y, index) =>
    bitDepth === 16 ? rows.readUInt16BE(y * rowBytes + index * 2) : sampleReader(rows, rowBytes, bitDepth)(y, index);

  let offset = 0;
  for (const pass of passes) {
    if (!pass.w || !pass.h) continue;
    const rowBytes = Math.ceil((pass.w * bitsPerPixel) / 8);
    const { rows, next } = unfilter(raw, offset, pass.w, pass.h, bpp, rowBytes);
    offset = next;
    const sample = sampleReader(rows, rowBytes, bitDepth);
    for (let py = 0; py < pass.h; py += 1) {
      for (let px = 0; px < pass.w; px += 1) {
        const x = pass.x0 + px * pass.dx;
        const y = pass.y0 + py * pass.dy;
        const o = (y * width + x) * 4;
        const s = px * channels;
        let r, g, b, a = 255;
        if (colorType === 3) {
          const index = sample(py, s);
          if (index * 3 + 2 >= palette.length) throw new Error("PNG palette index out of range");
          r = palette[index * 3];
          g = palette[index * 3 + 1];
          b = palette[index * 3 + 2];
          if (transparency && index < transparency.length) a = transparency[index];
        } else if (colorType === 0 || colorType === 4) {
          r = g = b = scale(sample(py, s));
          if (colorType === 4) a = sample(py, s + 1);
          else if (transparentGray !== null && fullSample(rows, rowBytes, py, s) === transparentGray) a = 0;
        } else {
          r = sample(py, s);
          g = sample(py, s + 1);
          b = sample(py, s + 2);
          if (colorType === 6) a = sample(py, s + 3);
          else if (transparentRgb
            && fullSample(rows, rowBytes, py, s) === transparentRgb[0]
            && fullSample(rows, rowBytes, py, s + 1) === transparentRgb[1]
            && fullSample(rows, rowBytes, py, s + 2) === transparentRgb[2]) a = 0;
        }
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = a;
      }
    }
  }
  return { width, height, rgba };
}

/**
 * Shrinks an RGBA image to fit within maxSide using area averaging on premultiplied alpha, so
 * transparent pixels don't bleed dark fringes into edges. Returns the image unchanged when it
 * already fits.
 */
export function downscale(image, maxSide) {
  const { width, height, rgba } = image;
  const factor = Math.min(1, maxSide / Math.max(width, height));
  if (factor >= 1) return image;
  const outW = Math.max(1, Math.round(width * factor));
  const outH = Math.max(1, Math.round(height * factor));

  const premultiplied = new Float32Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const a = rgba[i * 4 + 3] / 255;
    premultiplied[i * 4] = rgba[i * 4] * a;
    premultiplied[i * 4 + 1] = rgba[i * 4 + 1] * a;
    premultiplied[i * 4 + 2] = rgba[i * 4 + 2] * a;
    premultiplied[i * 4 + 3] = rgba[i * 4 + 3];
  }

  // Weights for one axis: each output cell averages the input cells it covers, fractionally.
  const spans = (inSize, outSize) => {
    const ratio = inSize / outSize;
    return Array.from({ length: outSize }, (_, o) => {
      const start = o * ratio;
      const end = start + ratio;
      const taps = [];
      for (let i = Math.floor(start); i < Math.min(inSize, Math.ceil(end)); i += 1) {
        const weight = Math.min(end, i + 1) - Math.max(start, i);
        if (weight > 0) taps.push([i, weight / ratio]);
      }
      return taps;
    });
  };

  const xSpans = spans(width, outW);
  const ySpans = spans(height, outH);
  const horizontal = new Float32Array(outW * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const o = (y * outW + x) * 4;
      for (const [i, weight] of xSpans[x]) {
        const s = (y * width + i) * 4;
        for (let c = 0; c < 4; c += 1) horizontal[o + c] += premultiplied[s + c] * weight;
      }
    }
  }
  const out = Buffer.alloc(outW * outH * 4);
  const pixel = new Float32Array(4);
  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      pixel.fill(0);
      for (const [i, weight] of ySpans[y]) {
        const s = (i * outW + x) * 4;
        for (let c = 0; c < 4; c += 1) pixel[c] += horizontal[s + c] * weight;
      }
      const o = (y * outW + x) * 4;
      const alpha = pixel[3];
      const unpremultiply = alpha > 0 ? 255 / alpha : 0;
      out[o] = Math.min(255, Math.round(pixel[0] * unpremultiply));
      out[o + 1] = Math.min(255, Math.round(pixel[1] * unpremultiply));
      out[o + 2] = Math.min(255, Math.round(pixel[2] * unpremultiply));
      out[o + 3] = Math.min(255, Math.round(alpha));
    }
  }
  return { width: outW, height: outH, rgba: out };
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** Picks, per row, the filter with the smallest sum of absolute values (the libpng heuristic). */
function filterRows(rows, rowBytes, height, bpp) {
  const out = Buffer.alloc((rowBytes + 1) * height);
  const candidate = Buffer.alloc(rowBytes);
  for (let y = 0; y < height; y += 1) {
    const row = y * rowBytes;
    let best = null;
    let bestScore = Infinity;
    let bestType = 0;
    for (let type = 0; type <= 4; type += 1) {
      let score = 0;
      for (let x = 0; x < rowBytes; x += 1) {
        const value = rows[row + x];
        const left = x >= bpp ? rows[row + x - bpp] : 0;
        const up = y > 0 ? rows[row - rowBytes + x] : 0;
        const upLeft = y > 0 && x >= bpp ? rows[row - rowBytes + x - bpp] : 0;
        const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][type];
        const filtered = (value - predictor) & 0xff;
        candidate[x] = filtered;
        score += filtered < 128 ? filtered : 256 - filtered;
      }
      if (score < bestScore) {
        bestScore = score;
        bestType = type;
        best = Buffer.from(candidate);
      }
    }
    out[y * (rowBytes + 1)] = bestType;
    best.copy(out, y * (rowBytes + 1) + 1);
  }
  return out;
}

function deflateSmallest(data) {
  const options = [zlibConstants.Z_DEFAULT_STRATEGY, zlibConstants.Z_FILTERED].map((strategy) =>
    deflateSync(data, { level: 9, memLevel: 9, strategy }),
  );
  return options.reduce((smallest, next) => (next.length < smallest.length ? next : smallest));
}

/**
 * Encodes RGBA pixels as the smallest of: an indexed PNG (when there are at most 256 distinct
 * colours, so it is lossless), RGB (when fully opaque) or RGBA.
 */
export function encodePng({ width, height, rgba }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  let opaque = true;
  const colours = new Map();
  for (let i = 0; i < width * height; i += 1) {
    const a = rgba[i * 4 + 3];
    if (a !== 255) opaque = false;
    if (colours.size <= 256) {
      const key = rgba.readUInt32BE(i * 4);
      if (!colours.has(key)) colours.set(key, colours.size);
    }
  }

  const candidates = [];
  if (colours.size <= 256) {
    // Opaque entries last lets tRNS stop early; sort translucent colours first.
    const entries = [...colours.keys()].sort((a, b) => (a & 0xff) - (b & 0xff));
    const index = new Map(entries.map((key, i) => [key, i]));
    const bitDepth = entries.length <= 2 ? 1 : entries.length <= 4 ? 2 : entries.length <= 16 ? 4 : 8;
    const rowBytes = Math.ceil((width * bitDepth) / 8);
    const rows = Buffer.alloc(rowBytes * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = index.get(rgba.readUInt32BE((y * width + x) * 4));
        const bit = x * bitDepth;
        rows[y * rowBytes + (bit >> 3)] |= value << (8 - bitDepth - (bit & 7));
      }
    }
    const plte = Buffer.alloc(entries.length * 3);
    const alphas = [];
    entries.forEach((key, i) => {
      plte[i * 3] = key >>> 24;
      plte[i * 3 + 1] = (key >>> 16) & 0xff;
      plte[i * 3 + 2] = (key >>> 8) & 0xff;
      alphas.push(key & 0xff);
    });
    while (alphas.length && alphas.at(-1) === 255) alphas.pop();
    const ihdr = Buffer.from(header);
    ihdr[8] = bitDepth;
    ihdr[9] = 3;
    const filtered = Buffer.alloc((rowBytes + 1) * height);
    for (let y = 0; y < height; y += 1) rows.copy(filtered, y * (rowBytes + 1) + 1, y * rowBytes, (y + 1) * rowBytes);
    candidates.push(Buffer.concat([
      SIGNATURE,
      chunk("IHDR", ihdr),
      chunk("PLTE", plte),
      ...(alphas.length ? [chunk("tRNS", Buffer.from(alphas))] : []),
      chunk("IDAT", deflateSmallest(filtered)),
      chunk("IEND", Buffer.alloc(0)),
    ]));
  }

  const channels = opaque ? 3 : 4;
  const rows = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i += 1) {
    for (let c = 0; c < channels; c += 1) rows[i * channels + c] = rgba[i * 4 + c];
  }
  const ihdr = Buffer.from(header);
  ihdr[8] = 8;
  ihdr[9] = opaque ? 2 : 6;
  candidates.push(Buffer.concat([
    SIGNATURE,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSmallest(filterRows(rows, width * channels, height, channels))),
    chunk("IEND", Buffer.alloc(0)),
  ]));

  return candidates.reduce((smallest, next) => (next.length < smallest.length ? next : smallest));
}
