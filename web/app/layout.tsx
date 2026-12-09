import type { Metadata, Viewport } from "next";
import {
  Alfa_Slab_One,
  Barlow_Condensed,
  Bricolage_Grotesque,
  Chakra_Petch,
  Encode_Sans_Expanded,
  Instrument_Sans,
  JetBrains_Mono,
  Righteous,
} from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { getArchive } from "@/lib/catalog.server";
import { FragmentLinks } from "@/components/fragment-links";
import { MediaPlayerHost, MediaPlayerProvider } from "@/components/media/media-session";
import { searchHref } from "@/lib/routes";
import { TAB_AUDIO_TEST } from "@/lib/tab-audio";
import "./globals.css";
import "./receiver.css";
import "./worlds.css";

// Hold the size-adjusted fallback for the page view if a preloaded face misses first paint.
const display = Barlow_Condensed({
  weight: ["600", "700", "800"],
  subsets: ["latin", "latin-ext"],
  display: "optional",
  variable: "--font-display",
});

const text = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  display: "optional",
  variable: "--font-text",
});

const crt = Chakra_Petch({ weight: "700", subsets: ["latin"], display: "optional", variable: "--font-crt" });
const cassette = Righteous({ weight: "400", subsets: ["latin"], display: "optional", variable: "--font-cassette" });
const analog = Alfa_Slab_One({ weight: "400", subsets: ["latin"], display: "optional", variable: "--font-analog" });
const lcd = JetBrains_Mono({ weight: "700", subsets: ["latin"], display: "optional", variable: "--font-lcd" });
const hud = Bricolage_Grotesque({ subsets: ["latin"], display: "optional", variable: "--font-hud" });
const leonida = Encode_Sans_Expanded({
  weight: ["700", "800"],
  // Latin only, like the other world faces: it is preloaded on every page, so it stays small.
  subsets: ["latin"],
  display: "optional",
  variable: "--font-leonida",
});

export const metadata: Metadata = {
  title: { default: "GTA Radio Archive", template: "%s – GTA Radio Archive" },
  description:
    "Radio stations, playlists and tracklists from Grand Theft Auto III to Grand Theft Auto VI, with the edition changes each source documents.",
};

export const viewport: Viewport = {
  themeColor: "#171b24",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const { games } = getArchive();
  const fonts = [display, text, crt, cassette, analog, lcd, hud, leonida].map((font) => font.variable).join(" ");
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <head>
        {/* Before first paint: show the receiver's live visualizer toggle only where it can work. */}
        <script dangerouslySetInnerHTML={{ __html: TAB_AUDIO_TEST }} />
        {/*
          Without JavaScript, controls that only work with it (track search) are hidden, and
          space reserved for them before hydration is released.
        */}
        <noscript>
          <style>
            {".js-only, .js-reserve { display: none !important; } .page--search { min-height: 0 !important; }" +
              " .search__nojs { position: static !important; }"}
          </style>
        </noscript>
      </head>
      <body>
        <MediaPlayerProvider>
          <FragmentLinks />
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          {children}
          <footer className="site-footer">
            <div className="shell site-footer__inner">
              <div className="site-footer__brand">
                <p className="site-footer__title">GTA Radio Archive</p>
                <p className="site-footer__note">
                  Compiled from game manuals, Rockstar announcements and GTA Wiki. Every release and playlist links to its
                  sources. Not affiliated with Rockstar Games.
                </p>
              </div>
              <nav aria-label="Footer" className="site-footer__nav">
                <ul>
                  {games.map((game) => (
                    <li key={game.slug}>
                      <Link href={game.href}>{game.game.name}</Link>
                    </li>
                  ))}
                  <li>
                    <Link href={searchHref()}>Find a track</Link>
                  </li>
                </ul>
              </nav>
            </div>
          </footer>
          <MediaPlayerHost />
        </MediaPlayerProvider>
      </body>
    </html>
  );
}
