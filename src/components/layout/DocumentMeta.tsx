import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { metaFor, ROUTE_META, SITE } from "../../lib/seo";

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`,
  );
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

/**
 * Keeps the title, description, canonical URL and social tags in step with the
 * route, so a shared or bookmarked deep link describes the page it points at.
 * Pages without an entry (blog placeholder, 404) are marked noindex.
 */
export function DocumentMeta() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const path = pathname.replace(/\/+$/, "") || "/";
    const meta = metaFor(path);
    const m = meta ?? ROUTE_META[0];
    const url = SITE.url + (meta ? path : "/");
    document.title = m.title;
    setMeta("name", "description", m.description);
    setMeta("property", "og:title", m.title);
    setMeta("property", "og:description", m.description);
    setMeta("property", "og:url", url);
    setMeta("name", "twitter:title", m.title);
    setMeta("name", "twitter:description", m.description);
    setMeta("name", "robots", meta ? "index, follow" : "noindex, follow");
    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = url;
  }, [pathname]);

  return null;
}
