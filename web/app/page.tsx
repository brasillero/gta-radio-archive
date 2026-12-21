import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/seo";
import { ArchiveHeader } from "@/components/archive-header";
import { RadioReceiver } from "@/components/radio-receiver";
import { WorldDirectory } from "@/components/world-directory";
import { getArchive } from "@/lib/catalog.server";

export const metadata = pageMetadata(
  "/",
  "GTA Radio Stations, Songs & Playlists",
  "Explore the radio stations of Grand Theft Auto III through VI. Find a song, browse station playlists and listen with YouTube or Spotify.",
);

export default function HomePage() {
  const { games } = getArchive();
  return (
    <>
      <StructuredData />
      <ArchiveHeader />
      <main id="main" tabIndex={-1} className="home-main">
        <h1 className="visually-hidden">GTA Radio Archive</h1>
        <RadioReceiver games={games} />
        <div className="shell home-directory"><WorldDirectory games={games} /></div>
      </main>
    </>
  );
}
