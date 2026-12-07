"use client";

import { useEffect } from "react";

/** Tracks the edition in view. Browser restoration and fragment links own the scroll position. */
export function StationPageEffects() {
  useEffect(() => {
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
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      nav?.classList.remove("is-sticky");
      if (frame) window.cancelAnimationFrame(frame);
      current?.removeAttribute("aria-current");
    };
  }, []);
  return null;
}
