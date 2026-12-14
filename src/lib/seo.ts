import { GROUPS } from "./groups";

/*
 * Page titles and descriptions, shared by the running app (document head on every
 * route change) and the build step in /seo, which writes a crawlable HTML file per
 * route for search engines and AI crawlers that don't run JavaScript.
 */

export const SITE = {
  url: "https://gautamdiwan.com",
  name: "Gautam Diwan",
  jobTitle: "Software Engineer",
  email: "gautam.diwan.work@gmail.com",
  github: "https://github.com/Gautam-Diwan",
  linkedin: "https://linkedin.com/in/gautamdiwan",
  image: "/og-image.png",
  photo: "/gautam.jpg",
  location: "Pittsburgh, PA",
  summary:
    "Gautam Diwan is a product-minded software engineer working end to end across web products, backend and distributed systems, applied AI, and machine learning. Master of Software Engineering – Scalable Systems at Carnegie Mellon (4.14 GPA). Four startups. Based in Pittsburgh, open to relocation, and open to full-time software engineering roles.",
} as const;

export type RouteMeta = { path: string; title: string; description: string };

const firstSentence = (s: string) =>
  s.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? s;

export const ROUTE_META: RouteMeta[] = [
  {
    path: "/",
    title: "Gautam Diwan · Software Engineer",
    description:
      "Gautam Diwan is a product-minded software engineer across web, systems, AI, and ML. Carnegie Mellon Master of Software Engineering – Scalable Systems; four startups; open to full-time roles.",
  },
  {
    path: "/about",
    title: "About Gautam Diwan · Experience, Education, Skills",
    description:
      "Experience at RedZone Robotics, Skilly, HCode, KDataScience and NIIT; Carnegie Mellon MSE – Scalable Systems; the toolkit and the way Gautam Diwan works.",
  },
  ...GROUPS.map((g) => ({
    path: g.path,
    title: `${g.label} Projects · Gautam Diwan`,
    description: `${g.tagline} ${firstSentence(g.description)}`,
  })),
  {
    path: "/visualizations",
    title: "Interactive Visualizations · Gautam Diwan",
    description:
      "Six live, in-browser demos built from Gautam Diwan's work: a database query executing through B+ tree indexes and an ARC buffer pool, a Blackwell GEMM kernel's pipeline step by step, matrix factorization training, MinHash and LSH near-duplicate removal, a bookstore growing from a monolith into CQRS, and diffusion-style text generation.",
  },
];

export const metaFor = (path: string) =>
  ROUTE_META.find((r) => r.path === path);
