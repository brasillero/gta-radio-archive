"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Event fired on window after a same-page jump, with the target element as `detail`. */
export const FRAGMENT_JUMP = "archive:fragment-jump";

function elementForHash(hash: string): HTMLElement | null {
  if (hash.length < 2) return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

/** Marks the element the address points at, replacing `:target`, which in-page jumps no longer update. */
function markTarget(element: HTMLElement | null) {
  for (const old of document.querySelectorAll("[data-target]")) {
    if (old !== element) old.removeAttribute("data-target");
  }
  element?.setAttribute("data-target", "");
}

/**
 * Same-page jump links (`<a href="#…">`: playlist lists, "Release history", skip links) scroll
 * to and focus their target and update the address with `history.replaceState`, keeping the
 * router's history state. A plain fragment click would push a history entry the Next.js router
 * does not own, and Back would then show the wrong page. The links stay real links, so they work
 * without JavaScript, and links to other pages are left alone.
 */
export function FragmentLinks() {
  const pathname = usePathname();

  useEffect(() => {
    document.documentElement.classList.add("fragment-js");
    const sync = () => markTarget(elementForHash(window.location.hash));
    sync();

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target) return;
      const url = new URL(link.href);
      if (!url.hash || url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
      if (url.search !== window.location.search) return;
      const target = elementForHash(url.hash);
      if (!target) return;
      event.preventDefault();
      window.history.replaceState(window.history.state, "", url.hash);
      markTarget(target);
      const shouldAnimate = !target.classList.contains("track")
        && window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
      target.scrollIntoView({ block: "start", behavior: shouldAnimate ? "smooth" : "instant" });
      if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      window.dispatchEvent(new CustomEvent(FRAGMENT_JUMP, { detail: target }));
    };

    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [pathname]);

  return null;
}
