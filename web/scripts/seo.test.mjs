// Check what crawlers see in the static export, without a browser or hydration.
import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import { test } from "node:test";
import sharp from "sharp";

const root = new URL("../out/", import.meta.url);
const site = "https://gta-fm.vercel.app/";
const read = (path) => readFile(new URL(path, root), "utf8");

test("the sitemap lists each indexable page once and each page has its own social card", async () => {
  const robots = await read("robots.txt");
  assert.ok(robots.includes(`Sitemap: ${site}sitemap.xml`));
  const sitemap = await read("sitemap.xml");
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);
  const expected = [];
  const images = new Set();
  const titles = new Set();
  const descriptions = new Set();

  for await (const file of glob("**/index.html", { cwd: root })) {
    const path = file.replaceAll("\\", "/").slice(0, -"index.html".length);
    if (path === "_not-found/" || path === "404/") continue;
    const url = site + path;
    expected.push(url);
    const html = await read(file);
    const head = html.split("</head>")[0];
    const meta = Object.fromEntries(Array.from(
      head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g), ([, name, value]) => [name, value],
    ));
    assert.doesNotMatch(meta.robots ?? "", /noindex/i, file);
    assert.ok(head.includes(`<link rel="canonical" href="${url}"`), file);
    assert.equal(meta["og:url"], url);
    assert.ok(meta.description && meta["og:title"], file);
    assert.equal(meta["og:description"], meta.description, file);
    assert.equal(meta["twitter:card"], "summary_large_image", file);
    assert.equal(meta["twitter:image"], meta["og:image"], file);
    const image = meta["og:image"];
    assert.ok(image.startsWith(site + "social/"), file);
    const info = await sharp(await readFile(new URL(image.slice(site.length), root))).metadata();
    assert.deepEqual([info.format, info.width, info.height], ["jpeg", 1200, 630], file);
    images.add(image);
    titles.add(meta["og:title"]);
    descriptions.add(meta.description);

    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
    assert.equal(data["@type"], path ? "BreadcrumbList" : "WebSite", file);
    assert.equal(path ? data.itemListElement.at(-1).item : data.url, url);
  }

  assert.ok(expected.includes(site));
  assert.deepEqual(urls.sort(), expected.sort());
  for (const unique of [images, titles, descriptions]) assert.equal(unique.size, expected.length);
});

test("every track available in the tuner has a shareable row on its station page", async () => {
  for await (const file of glob("games/*/radio.json", { cwd: root })) {
    const stations = JSON.parse(await read(file));
    for (const [href, tracks] of Object.entries(stations)) {
      const html = await read(href.slice(1) + "index.html");
      const anchors = new Set(Array.from(html.matchAll(/ id="(track-[^"]+)"/g), (match) => match[1]));
      for (const { id } of tracks) assert.ok(anchors.has(id), href + "#" + id);
    }
  }
});
