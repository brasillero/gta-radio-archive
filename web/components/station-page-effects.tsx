"use client";

import { useEffect } from "react";

/** The largest share of the screen above a linked track when it lands. */
const LANDING_SHARE = 0.4;

function targetTrack(): HTMLElement | null {
  let id: string;
  try {
    id = decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return null;
  }
  const row = id ? document.getElementById(id) : null;
  return row?.classList.contains("track") ? row : null;
}

/**
 * Where a linked track lands: its top at most 40% down the screen. Among the first six rows of its
 * playlist, the playlist heading shows above it when that still holds; otherwise the top of the
 * screen falls between two rows. Near the end of the page the browser stops where the page ends.
 */
function landOnTrack(row: HTMLElement) {
  const rows = Array.from(row.parentElement?.children ?? []);
  const index = rows.indexOf(row);
  const limit = window.innerHeight * LANDING_SHARE;
  const rowTop = row.getBoundingClientRect().top;
  const header = row.closest(".playlist")?.querySelector(".playlist__header");
  let above = 0;
  const withHeading = header ? rowTop - header.getBoundingClientRect().top + 16 : Infinity;
  if (index < 6 && withHeading <= limit) {
    above = withHeading;
  } else {
    for (let k = index - 1; k >= 0; k -= 1) {
      const height = rows[k]?.getBoundingClientRect().height ?? 0;
      if (above + height > limit * 0.6) break;
      above += height;
    }
    if (above === 0) above = 16;
  }
  window.scrollTo({ top: window.scrollY + rowTop - above, behavior: "instant" });
}

/**
 * Behaviour for station pages, set up on every visit including in-app navigation and Back/Forward:
 * a linked track lands where it and its context are in view, and the playlist list (sticky when it
 * fits the screen) marks the
 * playlist in view (the last one whose top has passed the upper third of the screen, or at the
 * bottom of the page the last one whose top is on screen).
 */
export function StationPageEffects() {
  useEffect(() => {
    let moved = false;
    const land = () => {
      const row = targetTrack();
      if (row) landOnTrack(row);
    };
    const settle = () => {
      if (!moved) land();
    };
    const markMoved = () => {
      moved = true;
    };
    const onHashChange = () => {
      moved = false;
      land();
    };
    land();
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("load", settle);
    void document.fonts?.ready.then(settle);
    const moveEvents = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    for (const type of moveEvents) window.addEventListener(type, markMoved, { passive: true });

    const nav = document.querySelector<HTMLElement>(".playlist-nav");
    const links = nav ? Array.from(nav.querySelectorAll<HTMLAnchorElement>(".playlist-nav__groups a")) : [];
    const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
    let current: HTMLAnchorElement | null = null;
    const mark = () => {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const line = atBottom ? window.innerHeight : window.innerHeight / 3;
      let found: HTMLAnchorElement | null = links[0] ?? null;
      sections.forEach((section, index) => {
        if (section && section.getBoundingClientRect().top <= line) found = links[index] ?? found;
      });
      if (found === current) return;
      current?.removeAttribute("aria-current");
      current = found;
      if (!current) return;
      current.setAttribute("aria-current", "location");
    };
    // The list stays in view only when it fits the screen whole, so it never needs a scroll box.
    const fit = () => {
      nav?.classList.toggle("is-sticky", nav.offsetHeight <= window.innerHeight - 32);
    };
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        mark();
      });
    };
    const onResize = () => {
      fit();
      onScroll();
    };
    if (links.length > 0) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);
      fit();
      mark();
    }

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("load", settle);
      for (const type of moveEvents) window.removeEventListener(type, markMoved);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      nav?.classList.remove("is-sticky");
      if (frame) window.cancelAnimationFrame(frame);
      current?.removeAttribute("aria-current");
      moved = true;
    };
  }, []);
  return null;
}
