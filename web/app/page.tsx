import { ArchiveHeader } from "@/components/archive-header";
import { RadioReceiver } from "@/components/radio-receiver";
import { WorldDirectory } from "@/components/world-directory";
import { getArchive } from "@/lib/catalog.server";

export default function HomePage() {
  const { games } = getArchive();
  return (
    <>
      <ArchiveHeader />
      <main id="main" tabIndex={-1} className="home-main">
        <h1 className="visually-hidden">GTA Radio Archive</h1>
        <RadioReceiver games={games} />
        <div className="shell home-directory"><WorldDirectory games={games} /></div>
      </main>
    </>
  );
}
