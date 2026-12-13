import type Lenis from "lenis";

/*
 * One place for everything scroll-related:
 *  - the Lenis instance (smooth wheel scrolling), so modals and in-page links can use it
 *  - a scroll-speed feed that the particle background, cursor dot and marquee read
 *  - an on-demand GSAP loader, so pages that don't animate on scroll never download it
 */

let lenis: Lenis | null = null;

export const getLenis = () => lenis;
export function setLenis(l: Lenis | null) {
  lenis = l;
  if (l && scrollTriggerUpdate) l.on("scroll", scrollTriggerUpdate);
}

/* ---------- scroll speed ---------- */

let velocity = 0;
let lastAt = 0;
const listeners = new Set<(v: number) => void>();

/** Called from Lenis on every scroll frame; `v` is pixels moved this frame (signed). */
export function publishVelocity(v: number) {
  velocity = v;
  lastAt = performance.now();
  listeners.forEach((fn) => fn(v));
}

/** Current scroll speed in px/frame, or 0 once scrolling has stopped. */
export function getScrollVelocity() {
  return performance.now() - lastAt > 120 ? 0 : velocity;
}

export function onScrollVelocity(fn: (v: number) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/* ---------- programmatic scrolling ---------- */

/** Smoothly scroll to an element or y position; honours `scroll-margin-top`. */
export function scrollToTarget(
  target: HTMLElement | number,
  opts: { reduced?: boolean | null; offset?: number } = {},
) {
  if (lenis) {
    lenis.scrollTo(target, {
      offset: opts.offset ?? 0,
      immediate: !!opts.reduced,
      duration: 1.1,
      easing: (t) => 1 - Math.pow(1 - t, 4),
    });
    return;
  }
  const y =
    typeof target === "number"
      ? target
      : target.getBoundingClientRect().top +
        window.scrollY +
        (opts.offset ?? 0);
  window.scrollTo({ top: y, behavior: opts.reduced ? "auto" : "smooth" });
}

/** Pause page scrolling (e.g. under a modal) and resume it. */
export function lockScroll() {
  lenis?.stop();
  return () => lenis?.start();
}

/* ---------- GSAP, loaded on demand ---------- */

let scrollTriggerUpdate: (() => void) | null = null;
let gsapPromise: Promise<typeof import("./gsap")> | null = null;

export function loadGsap() {
  gsapPromise ??= import("./gsap").then((mod) => {
    // keep ScrollTrigger in step with Lenis' smoothed position
    scrollTriggerUpdate = () => mod.ScrollTrigger.update();
    lenis?.on("scroll", scrollTriggerUpdate);
    return mod;
  });
  return gsapPromise;
}

/** Desktop with a mouse/trackpad, and motion allowed: where pinned scroll scenes run. */
export const PIN_QUERY =
  "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";
