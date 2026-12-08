import { useEffect, useLayoutEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useRouterState } from "@tanstack/react-router";
import { getLenis, publishVelocity, setLenis } from "../../lib/scroll";

/*
 * Smooth wheel/trackpad scrolling via Lenis. Touch scrolling stays native (syncTouch
 * is off), and Lenis turns its own smoothing off for prefers-reduced-motion. It still
 * reports scroll speed on every device, which the background and marquee react to.
 */
export function SmoothScroll() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.1,
      anchors: true,
      stopInertiaOnNavigate: true,
    });
    lenis.on("scroll", (l: Lenis) => publishVelocity(l.velocity));
    setLenis(lenis);
    return () => {
      setLenis(null);
      lenis.destroy();
    };
  }, []);

  // A new page: drop any leftover glide so the router's scroll restoration wins.
  useLayoutEffect(() => {
    getLenis()?.reset();
  }, [pathname]);

  return null;
}
