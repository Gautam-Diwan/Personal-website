import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";

/*
 * Loaded lazily through loadGsap() in ./scroll, so GSAP lands in its own chunk and
 * only downloads on pages that use a scroll scene or a draw-in.
 */
gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin);

// Content above a pinned scene (projects, experience) loads async and changes the
// page height; re-measure trigger positions when it does.
if (typeof ResizeObserver !== "undefined") {
  let t = 0;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = window.setTimeout(() => ScrollTrigger.refresh(), 150);
  }).observe(document.body);
}

export { gsap, ScrollTrigger };
