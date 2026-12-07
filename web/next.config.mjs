import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The app reads the catalog data and schemas from the parent package, so
// Turbopack and file tracing must treat the repository root as the root.
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: repoRoot,
  },
  outputFileTracingRoot: repoRoot,
  // `next dev` only: extra hosts (comma-separated) allowed to load dev resources and hot reload,
  // e.g. when the dev server is opened through a tailnet name instead of localhost.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean),
};

export default nextConfig;
