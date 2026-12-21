import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Instrument_Sans } from "next/font/google";
import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { getArchive } from "@/lib/catalog.server";
import { FragmentLinks } from "@/components/fragment-links";
import { MediaPlayerHost, MediaPlayerProvider } from "@/components/media/media-session";
import { SupportLink } from "@/components/support-link";
import { searchHref } from "@/lib/routes";
import { SITE_NAME } from "@/lib/seo";
import { TAB_AUDIO_TEST } from "@/lib/tab-audio";
import "./globals.css";
import "./receiver.css";
import "./worlds.css";

const display = Barlow_Condensed({
  weight: ["700", "800"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
});

const text = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-text",
});

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s – ${SITE_NAME}` },
};

export const viewport: Viewport = {
  themeColor: "#101113",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const { games } = getArchive();
  const fonts = [display, text].map((font) => font.variable).join(" ");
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
                <div className="site-footer__actions">
                  <SupportLink />
                  <a className="site-footer__github" href="https://github.com/brasillero/gta-radio-archive"
                    target="_blank" rel="external noreferrer" aria-label="View source on GitHub" title="View source on GitHub">
                    <Image src="/github.svg" width={24} height={24} alt="" unoptimized />
                  </a>
                </div>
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
