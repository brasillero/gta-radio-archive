// Next's static 404 omits the root layout's next/font preloads.
import { readFile, writeFile } from "node:fs/promises";

const home = new URL("../out/index.html", import.meta.url);
const notFound = new URL("../out/404.html", import.meta.url);
const exportedNotFound = new URL("../out/404/index.html", import.meta.url);
const html = await readFile(home, "utf8");
const preloads = html.match(/<link\b[^>]*\bas="font"[^>]*>/g);
if (!preloads?.length) throw new Error("The static export contains no font preloads to copy to the 404");

for (const file of [notFound, exportedNotFound]) {
  const existing = await readFile(file, "utf8").catch((error) => {
    if (file === exportedNotFound && error.code === "ENOENT") return null;
    throw error;
  });
  if (existing === null) continue;
  const missing = preloads.filter((preload) => !existing.includes(preload));
  if (missing.length) await writeFile(file, existing.replace("</head>", `${missing.join("")}</head>`));
}
