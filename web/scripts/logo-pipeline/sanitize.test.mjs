// node --test scripts/logo-pipeline/*.test.mjs   (pnpm test:logos)
import assert from "node:assert/strict";
import { test } from "node:test";
import { minifyPath, minifyPoints } from "./path.mjs";
import { decodePng, downscale, encodePng } from "./png.mjs";
import { isRejection, sanitizeSvg } from "./svg.mjs";

const clean = (svg) => sanitizeSvg(Buffer.from(svg)).svg.toString("utf8");
const rejects = (svg) => assert.throws(() => sanitizeSvg(Buffer.from(svg)), (error) => isRejection(error));
const SVG = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"';

test("removes script, foreignObject, animation and event handlers", () => {
  const out = clean(`<svg ${SVG} onload="alert(1)"><script>alert(1)</script><SCRIPT/>` +
    `<foreignObject><iframe src="https://example.com"/></foreignObject>` +
    `<set attributeName="href" to="javascript:alert(1)"/><animate attributeName="href"/>` +
    `<rect width="1" height="1" onclick="x()" ONMOUSEOVER="y()"/></svg>`);
  assert.doesNotMatch(out, /script|foreignObject|iframe|<set|<animate|onload|onclick|onmouseover/i);
  assert.match(out, /<rect width="1" height="1"\/>/);
});

test("keeps local references and drops external or script URLs", () => {
  const out = clean(`<svg ${SVG}><defs><path id="p" d="M0 0"/></defs>` +
    `<use xlink:href="#p"/><use href="https://evil.example/x.svg#p"/><use xlink:href="data:image/svg+xml,%3Csvg/%3E"/>` +
    `<image href="https://evil.example/x.png"/><a href="javascript:alert(1)"><rect width="1" height="1"/></a>` +
    `<rect fill="url(#p)" stroke="url(https://evil.example/f)" width="2" height="2"/></svg>`);
  assert.match(out, /<use href="#p"\/>/);
  assert.doesNotMatch(out, /evil|javascript|data:image\/svg|<a[\s>]|<image/);
  assert.match(out, /fill="url\(#p\)"/);
  assert.doesNotMatch(out, /stroke=/);
});

test("cleans style sheets and style attributes", () => {
  const out = clean(`<svg ${SVG}><style>@import url(https://evil.example/a.css); .a{fill:red;background:url(https://evil.example/b)} .b{fill:url(#g)}</style>` +
    `<rect class="a" style="fill:blue;background-image:url('//evil.example/c')" width="1" height="1"/></svg>`);
  assert.doesNotMatch(out, /@import|evil/);
  assert.match(out, /\.a\{fill:red;?\}/);
  assert.match(out, /fill:url\(#g\)/);
  assert.match(out, /style="fill:blue"/);
});

test("drops editor metadata and namespaced attributes", () => {
  const out = clean(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ` +
    `xmlns:sodipodi="x" width="20" height="10" inkscape:version="1"><metadata><x/></metadata><sodipodi:namedview/>` +
    `<g inkscape:label="L"><rect width="1" height="1"/></g></svg>`);
  assert.equal(out, '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10" viewBox="0 0 20 10"><g><rect width="1" height="1"/></g></svg>');
});

test("rejects entities, malformed XML and non-SVG roots", () => {
  rejects(`<!DOCTYPE svg [<!ENTITY x "y">]><svg ${SVG}>&x;</svg>`);
  rejects(`<svg ${SVG}><text>&custom;</text></svg>`);
  rejects(`<svg ${SVG}><g></svg>`);
  rejects(`<html><svg ${SVG}/></html>`);
  rejects(`<svg ${SVG}/><svg ${SVG}/>`);
  rejects(`<svg xmlns="http://www.w3.org/1999/xhtml" viewBox="0 0 1 1"/>`);
  rejects(`<svg ${SVG} a=unquoted/>`);
  rejects(`<svg xmlns="http://www.w3.org/2000/svg"/>`);
});

test("re-encodes an embedded PNG and refuses a fake one", () => {
  const pixels = { width: 2, height: 1, rgba: Buffer.from([255, 0, 0, 255, 0, 0, 255, 128]) };
  const png = encodePng(pixels).toString("base64");
  const out = clean(`<svg ${SVG}><image width="2" height="1" xlink:href="data:image/png;base64,${png}"/>` +
    `<image width="2" height="1" href="data:image/png;base64,${Buffer.from("<script>").toString("base64")}"/></svg>`);
  assert.equal((out.match(/<image/g) ?? []).length, 1);
  const embedded = /base64,([^"]+)/.exec(out)?.[1] ?? "";
  assert.deepEqual(decodePng(Buffer.from(embedded, "base64")).rgba, pixels.rgba);
});

test("PNG round trip and downscale", () => {
  const rgba = Buffer.alloc(40 * 20 * 4);
  for (let i = 0; i < 40 * 20; i += 1) rgba.set([i % 256, (i * 7) % 256, 90, i % 3 ? 255 : 0], i * 4);
  const image = { width: 40, height: 20, rgba };
  assert.deepEqual(decodePng(encodePng(image)), image);
  const small = downscale(image, 10);
  assert.equal(small.width, 10);
  assert.equal(small.height, 5);
  assert.throws(() => decodePng(Buffer.concat([encodePng(image), Buffer.from("trailing")])));
});

test("rounds path coordinates without drift", () => {
  assert.equal(minifyPath("M10.123,20.456l1.111,1.111L12.345 22.678z", 1), "M10.1 20.5l1.1 1.1L12.3 22.7z");
  // Naive rounding would turn every step into 0; the rounded points still advance.
  assert.equal(minifyPath("M0 0l.04 0l.04 0l.04 0l.04 0l.04 0", 1), "M0 0l0 0l.1 0l0 0l.1 0l0 0");
  assert.equal(minifyPath("M1 1a5 5 0 011 1", 0), "M1 1a5 5 0 0 1 1 1");
  assert.equal(minifyPath("M0 0 Q1 1", 1), "M0 0 Q1 1", "invalid data is left alone");
  assert.equal(minifyPoints("1.234,5.678 9.999,0", 2), "1.23 5.68 10 0");
});
