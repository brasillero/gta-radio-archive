// Parses an untrusted SVG with a strict XML tokenizer and rebuilds it from an element allowlist.
// Node built-ins only.
//
// Anything that could run script or load a resource is removed: <script>, <foreignObject>,
// animation elements (they can rewrite href), event-handler attributes, javascript: URLs, every
// href that is not a same-document "#id" reference (embedded data:image/png rasters excepted,
// which are decoded, validated and re-encoded), url() references that are not "#id", and
// @import in <style>. Editor metadata, comments, processing instructions and the DOCTYPE are
// dropped too. Malformed XML, entity declarations, unknown entities and a root that is not an
// SVG element are rejected outright.

import { decimalsFor, minifyPath, minifyPoints } from "./path.mjs";
import { decodePng, downscale, encodePng, hasPngSignature } from "./png.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const MAX_EMBEDDED_RASTER_SIDE = 320;

const ALLOWED_ELEMENTS = new Set([
  "svg", "g", "defs", "symbol", "use", "switch",
  "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan", "textPath",
  "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "marker",
  "image", "style",
  "filter", "feBlend", "feColorMatrix", "feComponentTransfer", "feComposite", "feDisplacementMap",
  "feDropShadow", "feFlood", "feFuncA", "feFuncB", "feFuncG", "feFuncR", "feGaussianBlur",
  "feMerge", "feMergeNode", "feMorphology", "feOffset", "feTurbulence",
]);

/** Removed with their content because they can run script, navigate or load other documents. */
const DANGEROUS_ELEMENTS = new Set([
  "script", "foreignObject", "iframe", "embed", "object", "audio", "video", "canvas",
  "animate", "animateColor", "animateMotion", "animateTransform", "set", "discard", "handler", "listener",
]);

/** Removed with their content as editor or document metadata that does not draw anything. */
const INERT_ELEMENTS = new Set(["metadata", "title", "desc", "sodipodi:namedview"]);

/** Elements whose href is meaningful (a same-document reference, or an embedded raster). */
const HREF_ELEMENTS = new Set(["use", "image", "textPath", "linearGradient", "radialGradient", "pattern", "filter"]);

const TEXT_ELEMENTS = new Set(["text", "tspan", "textPath", "style"]);

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

class SvgRejected extends Error {}

function reject(message) {
  throw new SvgRejected(message);
}

function decodeEntities(text) {
  return text.replace(/&([^;\s&]*);?/g, (match, name) => {
    if (!match.endsWith(";")) reject(`bare "&" in text`);
    if (name in ENTITIES) return ENTITIES[name];
    const numeric = /^#(x[0-9a-fA-F]{1,6}|[0-9]{1,7})$/.exec(name);
    if (!numeric) reject(`unknown entity &${name};`);
    const code = numeric[1].startsWith("x") ? parseInt(numeric[1].slice(1), 16) : Number(numeric[1]);
    if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) reject(`invalid character reference &${name};`);
    return String.fromCodePoint(code);
  });
}

const NAME = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;

/** Parses XML into { name, attributes: [[name, value]], children } and text strings. */
function parseXml(source) {
  let at = 0;
  const root = { name: "#document", attributes: [], children: [] };
  const stack = [root];
  const top = () => stack.at(-1);

  while (at < source.length) {
    if (source.startsWith("<!--", at)) {
      const end = source.indexOf("-->", at + 4);
      if (end < 0) reject("unterminated comment");
      at = end + 3;
    } else if (source.startsWith("<![CDATA[", at)) {
      const end = source.indexOf("]]>", at + 9);
      if (end < 0) reject("unterminated CDATA section");
      top().children.push(source.slice(at + 9, end));
      at = end + 3;
    } else if (source.startsWith("<?", at)) {
      const end = source.indexOf("?>", at + 2);
      if (end < 0) reject("unterminated processing instruction");
      at = end + 2;
    } else if (source.startsWith("<!", at)) {
      const end = source.indexOf(">", at + 2);
      if (end < 0) reject("unterminated declaration");
      const declaration = source.slice(at, end + 1);
      if (!/^<!DOCTYPE\s/i.test(declaration)) reject("unexpected markup declaration");
      if (declaration.includes("[")) reject("DOCTYPE with an internal subset (entity declarations)");
      if (stack.length > 1) reject("DOCTYPE inside an element");
      at = end + 1;
    } else if (source.startsWith("</", at)) {
      const end = source.indexOf(">", at);
      if (end < 0) reject("unterminated end tag");
      const name = source.slice(at + 2, end).trim();
      const open = stack.pop();
      if (!open || open === root || open.name !== name) reject(`mismatched end tag </${name}>`);
      at = end + 1;
    } else if (source[at] === "<") {
      at += 1;
      const nameMatch = /^[^\s/>]+/.exec(source.slice(at, at + 200));
      if (!nameMatch || !NAME.test(nameMatch[0])) reject("invalid element name");
      const element = { name: nameMatch[0], attributes: [], children: [] };
      at += nameMatch[0].length;
      let selfClosing = false;
      for (;;) {
        const space = /^\s*/.exec(source.slice(at, at + 1000))[0].length;
        at += space;
        if (source.startsWith("/>", at)) {
          selfClosing = true;
          at += 2;
          break;
        }
        if (source[at] === ">") {
          at += 1;
          break;
        }
        if (at >= source.length) reject("unterminated start tag");
        if (!space) reject(`missing space before attribute in <${element.name}>`);
        const attribute = /^([^\s=/>]+)\s*=\s*(["'])/.exec(source.slice(at, at + 300));
        if (!attribute || !NAME.test(attribute[1])) reject(`malformed attribute in <${element.name}>`);
        const valueStart = at + attribute[0].length;
        const valueEnd = source.indexOf(attribute[2], valueStart);
        if (valueEnd < 0) reject("unterminated attribute value");
        const raw = source.slice(valueStart, valueEnd);
        if (raw.includes("<")) reject("'<' in attribute value");
        if (element.attributes.some(([name]) => name === attribute[1])) reject(`duplicate attribute ${attribute[1]}`);
        element.attributes.push([attribute[1], decodeEntities(raw)]);
        at = valueEnd + 1;
      }
      if (stack.length === 1 && root.children.some((child) => typeof child !== "string")) reject("more than one root element");
      top().children.push(element);
      if (!selfClosing) stack.push(element);
    } else {
      const end = source.indexOf("<", at);
      const text = source.slice(at, end < 0 ? source.length : end);
      if (stack.length === 1 && text.trim()) reject("text outside the root element");
      top().children.push(decodeEntities(text));
      at = end < 0 ? source.length : end;
    }
  }
  if (stack.length !== 1) reject(`unclosed element <${top().name}>`);
  const elements = root.children.filter((child) => typeof child !== "string");
  if (elements.length !== 1) reject("no root element");
  return elements[0];
}

const LOCAL_REF = /^#[A-Za-z_][\w.:-]*$/;

/** True when every url() in a CSS value points inside this document. */
function cssUrlsAreLocal(css) {
  for (const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    if (!LOCAL_REF.test(match[2].trim())) return false;
  }
  return true;
}

function hasDangerousCss(css) {
  return /@import|expression\s*\(|javascript:|behavior\s*:|-moz-binding|\\/i.test(css) || !cssUrlsAreLocal(css);
}

/**
 * Cleans a style sheet: comments go, @import rules go, and any declaration with a url() that is
 * not "#id" (or any other dangerous construct) is dropped. Returns the CSS and whether it changed.
 */
function sanitizeStyleSheet(css, note) {
  let out = css.replace(/\/\*[\s\S]*?\*\//g, "");
  if (/@import/i.test(out)) {
    note("security", "removed @import from <style>");
    out = out.replace(/@import[^;]*;?/gi, "");
  }
  out = out.replace(/([{;])([^{};]*)(?=[;}])/g, (whole, lead, declaration) => {
    if (!hasDangerousCss(declaration)) return whole;
    note("security", `removed CSS declaration "${declaration.trim().slice(0, 60)}"`);
    return lead;
  });
  if (/@font-face|@namespace|@charset/i.test(out) || hasDangerousCss(out)) reject("style sheet still unsafe after cleaning");
  return out.replace(/\s+/g, " ").trim();
}

function sanitizeStyleAttribute(css, note) {
  const kept = css
    .split(";")
    .filter((declaration) => {
      if (!declaration.trim()) return false;
      if (!hasDangerousCss(declaration)) return true;
      note("security", `removed style declaration "${declaration.trim().slice(0, 60)}"`);
      return false;
    })
    .map((declaration) => declaration.trim());
  return kept.join(";");
}

/** Validates an embedded raster and returns a fresh data: URL, or null to drop the image. */
function sanitizeDataImage(value, note) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(value);
  if (!match) {
    note("security", "removed <image> with a non-PNG or external source");
    return null;
  }
  const bytes = Buffer.from(match[1].replace(/\s+/g, ""), "base64");
  if (!hasPngSignature(bytes)) {
    note("security", "removed embedded image without a PNG signature");
    return null;
  }
  let image;
  try {
    image = decodePng(bytes);
  } catch (error) {
    note("security", `removed embedded PNG that failed to decode (${error.message})`);
    return null;
  }
  const smaller = downscale(image, MAX_EMBEDDED_RASTER_SIDE);
  if (smaller !== image) note("size", `downscaled embedded PNG ${image.width}x${image.height} to ${smaller.width}x${smaller.height}`);
  return `data:image/png;base64,${encodePng(smaller).toString("base64")}`;
}

function resolvePrefix(name, scopes) {
  const colon = name.indexOf(":");
  if (colon < 0) return { prefix: null, local: name };
  return { prefix: name.slice(0, colon), local: name.slice(colon + 1), ns: scopes.get(name.slice(0, colon)) };
}

function sanitizeElement(element, scopes, note) {
  const localScopes = new Map(scopes);
  for (const [name, value] of element.attributes) {
    if (name === "xmlns") localScopes.set("", value);
    else if (name.startsWith("xmlns:")) localScopes.set(name.slice(6), value);
  }

  // Elements in a prefixed namespace (sodipodi:, inkscape:, rdf:, i: and so on) are editor data,
  // except an explicit svg: prefix, which is the SVG namespace.
  const { prefix, local, ns } = resolvePrefix(element.name, localScopes);
  const defaultNs = localScopes.get("") ?? null;
  let name = local;
  if (prefix !== null && ns !== SVG_NS) {
    note("inert", `removed <${element.name}>`);
    return null;
  }
  if (prefix === null && defaultNs !== SVG_NS) {
    note("security", `removed <${element.name}> outside the SVG namespace`);
    return null;
  }
  if (DANGEROUS_ELEMENTS.has(name)) {
    note("security", `removed <${name}>`);
    return null;
  }
  if (INERT_ELEMENTS.has(name)) {
    note("inert", `removed <${name}>`);
    return null;
  }
  if (name === "a") {
    note("security", "replaced <a> with <g>");
    name = "g";
  }
  if (!ALLOWED_ELEMENTS.has(name)) {
    note("security", `removed unknown element <${name}>`);
    return null;
  }

  const attributes = [];
  for (const [attributeName, rawValue] of element.attributes) {
    if (attributeName === "xmlns" || attributeName.startsWith("xmlns:")) continue;
    const attr = resolvePrefix(attributeName, localScopes);
    let outName = attributeName;
    if (attr.prefix !== null) {
      if (attr.prefix === "xml" && attr.local === "space") outName = "xml:space";
      else if (attr.ns === XLINK_NS && attr.local === "href") outName = "xlink:href";
      else {
        note("inert", `removed attribute ${attributeName}`);
        continue;
      }
    }
    const lower = outName.toLowerCase();
    if (lower.startsWith("on")) {
      note("security", `removed event handler ${outName} on <${name}>`);
      continue;
    }
    if (lower.startsWith("data-")) {
      note("inert", `removed ${outName}`);
      continue;
    }
    let value = rawValue;
    if (/javascript:|vbscript:/i.test(value.replace(/[\s\u0000-\u001f]/g, ""))) {
      note("security", `removed ${outName} with a script URL`);
      continue;
    }
    if (lower === "href" || lower === "xlink:href") {
      const trimmed = value.trim();
      if (!HREF_ELEMENTS.has(name)) {
        note("inert", `removed ${outName} on <${name}>`);
        continue;
      }
      if (name === "image" && trimmed.startsWith("data:")) {
        const safe = sanitizeDataImage(trimmed, note);
        if (!safe) return null;
        value = safe;
      } else if (!LOCAL_REF.test(trimmed)) {
        note("security", `removed external ${outName}="${trimmed.slice(0, 60)}" on <${name}>`);
        if (name === "use" || name === "image") return null;
        continue;
      }
      // One spelling is enough; modern renderers read href, older ones xlink:href.
      outName = "href";
    } else if (lower === "src" || lower === "action" || lower === "formaction" || lower === "externalresourcesrequired") {
      note("security", `removed ${outName}`);
      continue;
    } else if (lower === "style") {
      value = sanitizeStyleAttribute(value, note);
      if (!value) continue;
    } else if (/url\(/i.test(value) && !cssUrlsAreLocal(value)) {
      note("security", `removed ${outName} with an external url()`);
      continue;
    }
    if (name === "image" && lower !== "href" && lower !== "xlink:href" && /^data:/i.test(value.trim())) continue;
    attributes.push([outName, value]);
  }
  if (name === "image" && !attributes.some(([attributeName]) => attributeName === "href")) {
    note("security", "removed <image> without a safe source");
    return null;
  }

  const children = [];
  for (const child of element.children) {
    if (typeof child === "string") {
      if (TEXT_ELEMENTS.has(name)) children.push(name === "style" ? sanitizeStyleSheet(child, note) : child);
      else if (child.trim()) {
        note("inert", `removed stray text in <${name}>`);
      }
      continue;
    }
    const clean = sanitizeElement(child, localScopes, note);
    if (clean) children.push(clean);
  }
  return { name, attributes, children };
}

function escapeText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttribute(text) {
  return escapeText(text).replace(/"/g, "&quot;").replace(/\s+/g, " ").trim();
}

function serialize(node) {
  if (typeof node === "string") return escapeText(node);
  const attributes = node.attributes.map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join("");
  if (!node.children.length) return `<${node.name}${attributes}/>`;
  return `<${node.name}${attributes}>${node.children.map(serialize).join("")}</${node.name}>`;
}

function parseLength(value) {
  const match = /^\s*([0-9]*\.?[0-9]+(?:e[-+]?\d+)?)\s*(px)?\s*$/i.exec(value ?? "");
  return match ? Number(match[1]) : null;
}

/** Plain colour of a CSS colour string as [r, g, b] 0..255, or null for none/gradients/unknown. */
function parseColour(value) {
  const text = value.trim().toLowerCase();
  if (!text || text === "none" || text === "transparent" || text.startsWith("url(")) return null;
  const named = { black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], blue: [0, 0, 255], green: [0, 128, 0], yellow: [255, 255, 0] };
  if (text in named) return named[text];
  let hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)?.[1];
  if (hex) {
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(text);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

/**
 * A rough estimate of a sanitized SVG's paint luminance, 0 (dark) to 1 (light): the fills of its
 * shapes, inherited and resolved through class rules, weighted towards large basic shapes. Used
 * only to pick a light or dark plate; fetch-logos.mjs can override it per station.
 */
function estimateLuminance(root, viewBoxArea) {
  const classFills = new Map();
  const visit = (node, fn) => {
    if (typeof node === "string") return;
    fn(node);
    node.children.forEach((child) => visit(child, fn));
  };
  visit(root, (node) => {
    if (node.name !== "style") return;
    const css = node.children.join("");
    for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const fill = /(?:^|;)\s*fill\s*:\s*([^;]+)/.exec(rule[2])?.[1];
      if (!fill) continue;
      for (const selector of rule[1].split(",")) {
        const cls = /^\s*\.([\w-]+)\s*$/.exec(selector)?.[1];
        if (cls) classFills.set(cls, fill.trim());
      }
    }
  });
  const SHAPES = new Set(["path", "rect", "circle", "ellipse", "polygon", "polyline", "text"]);
  let total = 0;
  let weight = 0;
  const walk = (node, inherited) => {
    if (typeof node === "string" || node.name === "defs" || node.name === "clipPath" || node.name === "mask" || node.name === "style") return;
    const attrs = new Map(node.attributes);
    let fill = inherited;
    for (const cls of (attrs.get("class") ?? "").split(/\s+/)) if (classFills.has(cls)) fill = classFills.get(cls);
    if (attrs.has("fill")) fill = attrs.get("fill");
    const styleFill = /(?:^|;)\s*fill\s*:\s*([^;]+)/.exec(attrs.get("style") ?? "")?.[1];
    if (styleFill) fill = styleFill;
    if (SHAPES.has(node.name)) {
      const colour = parseColour(fill);
      if (colour) {
        let area = null;
        const num = (key) => Number(attrs.get(key) ?? 0);
        if (node.name === "rect") area = num("width") * num("height");
        else if (node.name === "circle") area = Math.PI * num("r") ** 2;
        else if (node.name === "ellipse") area = Math.PI * num("rx") * num("ry");
        const w = area !== null && viewBoxArea > 0 ? Math.max(1, (20 * area) / viewBoxArea) : 1;
        const [r, g, b] = colour.map((c) => c / 255);
        total += (0.2126 * r + 0.7152 * g + 0.0722 * b) * w;
        weight += w;
      }
    }
    node.children.forEach((child) => walk(child, fill));
  };
  walk(root, "black");
  return weight ? total / weight : 0;
}

/** Containers whose content may use another coordinate system (object bounding box units, own viewBox). */
const OTHER_UNITS = new Set(["clipPath", "mask", "pattern", "symbol", "marker", "defs"]);

/**
 * Rounds path and polygon coordinates to 1/10000 of the drawing's size. Content under a scaling
 * transform or in another coordinate system is left exactly as it was.
 */
function minifyGeometry(node, decimals) {
  if (typeof node === "string" || OTHER_UNITS.has(node.name)) return;
  const transform = node.attributes.find(([name]) => name === "transform")?.[1] ?? "";
  if (/matrix|scale|skew/i.test(transform)) return;
  node.attributes = node.attributes.map(([name, value]) => {
    if (name === "d" && node.name === "path") return [name, minifyPath(value, decimals)];
    if (name === "points" && (node.name === "polygon" || node.name === "polyline")) return [name, minifyPoints(value, decimals)];
    return [name, value];
  });
  node.children.forEach((child) => minifyGeometry(child, decimals));
}

/**
 * Sanitizes SVG bytes. Returns { svg: Buffer, width, height, notes, luminance } or throws
 * SvgRejected (exported as `isRejection`) when the input can't be made safe.
 */
export function sanitizeSvg(bytes) {
  let source;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    reject("not valid UTF-8");
  }
  if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
  if (/<!ENTITY/i.test(source)) reject("entity declarations");
  const head = source.replace(/^(\s|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*>)*/i, "");
  if (!/^<svg[\s>]/.test(head)) reject("root element is not <svg>");

  const notes = [];
  const note = (kind, message) => notes.push({ kind, message });
  const parsed = parseXml(source);
  const rootScopes = new Map();
  const clean = sanitizeElement(parsed, rootScopes, note);
  if (!clean || clean.name !== "svg") reject("root element is not an SVG element in the SVG namespace");

  const attrs = new Map(clean.attributes);
  let width;
  let height;
  const viewBox = attrs.get("viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (viewBox && viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0) {
    [, , width, height] = viewBox;
  } else {
    width = parseLength(attrs.get("width"));
    height = parseLength(attrs.get("height"));
    if (!width || !height) reject("no usable viewBox or width/height");
    attrs.set("viewBox", `0 0 ${width} ${height}`);
    note("layout", "added a viewBox from width and height");
  }
  // The intrinsic size is the viewBox, so the logo scales as one picture wherever it is drawn.
  for (const drop of ["x", "y", "id", "version", "enable-background", "style", "xml:space"]) {
    if (drop === "style" && !/enable-background/.test(attrs.get("style") ?? "")) continue;
    attrs.delete(drop);
  }
  attrs.set("width", String(width));
  attrs.set("height", String(height));
  const hasXmlSpace = parsed.attributes.some(([name, value]) => name === "xml:space" && value === "preserve");
  const usesText = JSON.stringify(clean.children).includes('"name":"text"');
  const rootAttributes = [["xmlns", SVG_NS], ...[...attrs].filter(([name]) => name !== "xmlns")];
  if (hasXmlSpace && usesText) rootAttributes.push(["xml:space", "preserve"]);
  clean.attributes = rootAttributes;

  minifyGeometry(clean, decimalsFor(Math.max(width, height)));
  const svg = Buffer.from(serialize(clean), "utf8");
  return { svg, width, height, notes, luminance: estimateLuminance(clean, width * height) };
}

export function isRejection(error) {
  return error instanceof SvgRejected;
}
