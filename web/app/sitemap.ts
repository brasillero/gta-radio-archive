import type { MetadataRoute } from "next";
import { archivePages } from "@/lib/pages.server";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return archivePages().map(({ href }) => ({ url: absoluteUrl(href) }));
}
