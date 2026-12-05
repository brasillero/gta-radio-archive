import { buildSearchIndex } from "@/lib/search-index.server";

export const dynamic = "force-static";

export function GET() {
  return Response.json(buildSearchIndex());
}
