import { archivePages } from "@/lib/pages.server";
import { cardFilename } from "@/lib/seo";
import { renderCard } from "@/lib/social-card.server";

export const dynamic = "force-static";
export const dynamicParams = false;

const pages = new Map(archivePages().map((page) => [cardFilename(page.href), page]));

export function generateStaticParams() {
  return [...pages.keys()].map((image) => ({ image }));
}

export async function GET(_: Request, { params }: { params: Promise<{ image: string }> }) {
  const page = pages.get((await params).image);
  if (!page) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await renderCard(page)), { headers: { "Content-Type": "image/jpeg" } });
}
