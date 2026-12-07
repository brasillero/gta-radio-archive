import { getArchive, getGame } from "@/lib/catalog.server";
import type { RadioSetlists } from "@/lib/radio";
import { radioTracks } from "@/lib/radio.server";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return getArchive().games.map(({ slug }) => ({ game: slug }));
}

export async function GET(_: Request, { params }: { params: Promise<{ game: string }> }) {
  const game = getGame((await params).game);
  if (!game) return new Response(null, { status: 404 });
  const setlists: RadioSetlists = Object.fromEntries(game.stations.map((station) => [station.href, radioTracks(station)]));
  return Response.json(setlists);
}
