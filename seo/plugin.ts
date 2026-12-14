import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import {
  experiences,
  projects,
  skills,
  type ExperienceSeed,
  type ProjectSeed,
} from "../convex/content";
import { GROUPS, GROUP_BY_ID, type GroupId } from "../src/lib/groups";
import { ROUTE_META, SITE, type RouteMeta } from "../src/lib/seo";

/*
 * Build step: the site is a client-rendered React app, so its HTML shell is empty
 * until JavaScript runs. Search engines render JS, but most AI crawlers (GPTBot,
 * ClaudeBot, PerplexityBot, …) and link unfurlers read the raw HTML only.
 *
 * For every route this writes an HTML file with the route's own title, description,
 * canonical URL, Open Graph tags and JSON-LD, plus the page's real content as plain
 * semantic HTML inside #root. React replaces that content when it mounts; browsers
 * with JavaScript hide it until then (the `js` class), so visitors never see it.
 *
 * It also writes robots.txt, sitemap.xml, llms.txt and llms-full.txt from the same data.
 */

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const abs = (p: string) => SITE.url + (p === "/" ? "/" : p);

const EDUCATION = [
  {
    school: "Carnegie Mellon University",
    degree: "Master of Software Engineering – Scalable Systems",
    meta: "Pittsburgh, PA · GPA 4.14 / 4.33 · Expected December 2026",
    detail:
      "Software Architectures, Database Systems (15-645), API Design, DevOps, Product Management, ML Systems (15-642), Machine Learning with Large Datasets (10-805), Diffusion and Flow Matching (10-799, A+).",
  },
  {
    school: "Thapar Institute of Engineering and Technology",
    degree: "B.E. Computer Engineering, Conversational AI specialization",
    meta: "Patiala, India · June 2023",
    detail: "NLP, speech processing, data science, and machine learning.",
  },
];

const DEMOS: Record<GroupId, { title: string; body: string }> = {
  systems: {
    title: "From SQL to pages in memory",
    body: "A query is optimized into an index nested-loop join, then executed through two B+ tree indexes (one descent, then a walk along the leaf chain) with every page access going through a 4-frame buffer pool managed by ARC, the replacement policy built for CMU's BusTub.",
  },
  ml: {
    title: "Matrix factorization, trained in front of you",
    body: "Collaborative filtering in the browser: sparse ratings are factored into user and item embeddings, trained with SGD on observed entries, with missing ratings predicted as a bias plus a dot product.",
  },
  ai: {
    title: "Ask me something",
    body: "Answers render like a masked text diffusion model: every token starts as noise and is refined in parallel over denoising steps.",
  },
  web: {
    title: "From one app to CQRS, in four moves",
    body: "The Cloud Bookstore from CMU 17-647 as it evolved: a FastAPI monolith on EC2, services behind web and mobile BFFs, Kubernetes with Kafka and a circuit breaker, then CQRS with a MongoDB read model synced from Aurora MySQL, plus LLM book summaries from OpenRouter.",
  },
};

/** Further demos listed on /visualizations only (EXTRA_SHOWCASES in Showcase.tsx). */
const EXTRA_DEMOS: Partial<Record<GroupId, { title: string; body: string }[]>> =
  {
    systems: [
      {
        title: "Ten steps to a busy tensor core",
        body: "The Blackwell FP16 GEMM from CMU 15-642 as a modeled timeline of one SM: synchronous copies, TMA async loads, double buffering, warp specialization, a 4-stage pipeline, 2-CTA clusters and two MMA consumers, showing tensor-core utilization and what it waits on at each step.",
      },
    ],
    ml: [
      {
        title: "Deduplicating the web, one bucket at a time",
        body: "The MinHash and LSH near-duplicate filter run over 5 million Common Crawl documents for CMU 10-805, on eight editable documents: character shingles, MinHash signatures, banded LSH buckets with the candidate S-curve, and min-label propagation that keeps one document per cluster.",
      },
    ],
  };

const byRecency = <T extends { sortKey: number }>(a: T, b: T) =>
  b.sortKey - a.sortKey;

function projectsIn(id: GroupId) {
  const pinned = GROUP_BY_ID[id].pinned ?? [];
  const rank = (slug: string) => {
    const i = pinned.indexOf(slug);
    return i === -1 ? pinned.length : i;
  };
  return projects
    .filter((p) => p.groups.includes(id))
    .sort(byRecency)
    .sort((a, b) => rank(a.slug) - rank(b.slug));
}

const dates = (x: { startDate: string; endDate?: string }) =>
  `${x.startDate} – ${x.endDate ?? "Present"}`;

/* ---------- HTML ---------- */

function projectHtml(p: ProjectSeed) {
  const links = [
    p.githubUrl && `<a href="${esc(p.githubUrl)}">Source code</a>`,
    p.liveUrl && `<a href="${esc(p.liveUrl)}">Live site</a>`,
  ].filter(Boolean);
  return `<article>
<h3>${esc(p.title)}</h3>
<p>${esc(p.context)} · ${esc(dates(p))}</p>
<p>${esc(p.longDescription)}</p>
<ul>${p.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
${p.metrics?.length ? `<p>${p.metrics.map((m) => `${esc(m.label)}: ${esc(m.value)}`).join(" · ")}</p>` : ""}
<p>Technologies: ${esc(p.technologies.join(", "))}</p>
${links.length ? `<p>${links.join(" · ")}</p>` : ""}
</article>`;
}

function experienceHtml(e: ExperienceSeed) {
  return `<article>
<h3>${esc(e.position)}, ${esc(e.company)}</h3>
<p>${esc(e.location)} · ${esc(dates(e))}</p>
<p>${esc(e.summary)}</p>
<ul>${e.description.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>
<p>Technologies: ${esc(e.technologies.join(", "))}</p>
</article>`;
}

const contactHtml = `<section>
<h2>Contact</h2>
<p>Email: <a href="mailto:${SITE.email}">${SITE.email}</a> · <a href="${SITE.linkedin}">LinkedIn</a> · <a href="${SITE.github}">GitHub</a></p>
</section>`;

const navHtml = `<nav aria-label="Site">
<a href="/">Home</a> · <a href="/about">About</a> · ${GROUPS.map((g) => `<a href="${g.path}">${esc(g.label)}</a>`).join(" · ")} · <a href="/visualizations">Visualizations</a>
</nav>`;

function bodyFor(route: RouteMeta) {
  const p = route.path;
  let main = "";
  if (p === "/") {
    main = `<h1>Gautam Diwan, product-minded software engineer</h1>
<p>${esc(SITE.summary)}</p>
<h2>What I work on</h2>
<ul>${GROUPS.map((g) => `<li><a href="${g.path}">${esc(g.label)}</a>: ${esc(g.tagline)}</li>`).join("")}</ul>
<h2>Where I've worked</h2>
<ul>${[...experiences]
      .sort(byRecency)
      .map(
        (e) =>
          `<li>${esc(e.company)}: ${esc(e.position)} (${esc(dates(e))})</li>`,
      )
      .join("")}</ul>`;
  } else if (p === "/about") {
    main = `<h1>About Gautam Diwan</h1>
<p>${esc(SITE.summary)}</p>
<section><h2>Experience</h2>${[...experiences].sort(byRecency).map(experienceHtml).join("")}</section>
<section><h2>Education</h2>${EDUCATION.map((e) => `<article><h3>${esc(e.degree)}, ${esc(e.school)}</h3><p>${esc(e.meta)}</p><p>${esc(e.detail)}</p></article>`).join("")}</section>
<section><h2>Toolkit</h2><ul>${skills.map((s) => `<li>${esc(s.category)}: ${esc(s.items.join(", "))}</li>`).join("")}</ul></section>`;
  } else if (p === "/visualizations") {
    main = `<h1>Interactive visualizations</h1>
<p>${esc(route.description)}</p>
${GROUPS.map((g) => `<section><h2>${esc(g.label)}: ${esc(DEMOS[g.id].title)}</h2><p>${esc(DEMOS[g.id].body)}</p>${(EXTRA_DEMOS[g.id] ?? []).map((x) => `<h2>${esc(g.label)}: ${esc(x.title)}</h2><p>${esc(x.body)}</p>`).join("")}<p><a href="${g.path}">${esc(g.label)} projects</a></p></section>`).join("")}`;
  } else {
    const g = GROUPS.find((x) => x.path === p)!;
    const list = projectsIn(g.id);
    const roles = experiences.filter((e) => e.groups.includes(g.id));
    main = `<h1>${esc(g.label)}</h1>
<p>${esc(g.tagline)}</p>
<p>${esc(g.description)}</p>
<section><h2>Interactive demo: ${esc(DEMOS[g.id].title)}</h2><p>${esc(DEMOS[g.id].body)}</p></section>
<section><h2>${esc(g.label)} projects (${list.length})</h2>${list.map(projectHtml).join("")}</section>
${roles.length ? `<section><h2>Where I did this at work</h2>${roles.map((e) => `<p>${esc(e.position)}, ${esc(e.company)} (${esc(dates(e))}): ${esc(e.summary)}</p>`).join("")}</section>` : ""}`;
  }
  return `<div id="seo-static">
<header><a href="/">${SITE.name}</a></header>
${navHtml}
<main>
${main}
${contactHtml}
</main>
</div>`;
}

/* ---------- head ---------- */

const person = {
  "@type": "Person",
  "@id": `${SITE.url}/#person`,
  name: SITE.name,
  url: SITE.url,
  image: abs(SITE.photo),
  email: `mailto:${SITE.email}`,
  jobTitle: SITE.jobTitle,
  description: SITE.summary,
  address: {
    "@type": "PostalAddress",
    addressLocality: "Pittsburgh",
    addressRegion: "PA",
    addressCountry: "US",
  },
  alumniOf: [
    { "@type": "CollegeOrUniversity", name: "Carnegie Mellon University" },
    {
      "@type": "CollegeOrUniversity",
      name: "Thapar Institute of Engineering and Technology",
    },
  ],
  knowsAbout: [
    "Full-stack web development",
    "Distributed systems",
    "Database systems",
    "Large language model agents",
    "Machine learning systems",
    "Diffusion models",
    "GPU programming",
    ...skills.flatMap((s) => s.items).slice(0, 30),
  ],
  sameAs: [SITE.github, SITE.linkedin],
};

function jsonLd(route: RouteMeta) {
  const graph: object[] = [
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      url: SITE.url,
      name: SITE.name,
      publisher: { "@id": `${SITE.url}/#person` },
    },
    person,
    {
      "@type":
        route.path === "/" || route.path === "/about"
          ? "ProfilePage"
          : "WebPage",
      url: abs(route.path),
      name: route.title,
      description: route.description,
      isPartOf: { "@id": `${SITE.url}/#website` },
      ...(route.path === "/" || route.path === "/about"
        ? { mainEntity: { "@id": `${SITE.url}/#person` } }
        : { about: { "@id": `${SITE.url}/#person` } }),
    },
  ];
  const g = GROUPS.find((x) => x.path === route.path);
  if (g)
    graph.push({
      "@type": "ItemList",
      name: `${g.label} projects by ${SITE.name}`,
      itemListElement: projectsIn(g.id).map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "CreativeWork",
          name: p.title,
          description: p.description,
          creator: { "@id": `${SITE.url}/#person` },
          keywords: p.technologies.join(", "),
          ...(p.githubUrl ? { codeRepository: p.githubUrl } : {}),
          ...(p.liveUrl ? { url: p.liveUrl } : {}),
        },
      })),
    });
  // "<" escaped so content can never close the script tag
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  }).replace(/</g, "\\u003c");
}

function headFor(route: RouteMeta) {
  const url = abs(route.path);
  const t = esc(route.title);
  const d = esc(route.description);
  return `<title>${t}</title>
    <meta name="description" content="${d}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta name="author" content="${SITE.name}" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" type="text/plain" title="LLM-readable summary" href="/llms.txt" />
    <meta property="og:type" content="${route.path === "/" || route.path === "/about" ? "profile" : "website"}" />
    <meta property="og:site_name" content="${SITE.name}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${abs(SITE.image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${SITE.name}, software engineer" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${abs(SITE.image)}" />
    <script type="application/ld+json">${jsonLd(route)}</script>`;
}

/* ---------- text files ---------- */

function llmsTxt() {
  return `# ${SITE.name}

> ${SITE.summary}

Contact: ${SITE.email} · LinkedIn: ${SITE.linkedin} · GitHub: ${SITE.github}

## Pages

${ROUTE_META.map((r) => `- [${r.title}](${abs(r.path)}): ${r.description}`).join("\n")}

## Full content

- [Everything on this site as plain text](${SITE.url}/llms-full.txt): experience, education, skills, and every project with metrics.
`;
}

function llmsFullTxt() {
  const proj = (p: ProjectSeed) =>
    `### ${p.title}

${p.context} · ${dates(p)} · Domains: ${p.groups.map((g) => GROUP_BY_ID[g].label).join(", ")}

${p.longDescription}

${p.highlights.map((h) => `- ${h}`).join("\n")}
${p.metrics?.length ? `\nMetrics: ${p.metrics.map((m) => `${m.label} ${m.value}`).join("; ")}\n` : ""}
Technologies: ${p.technologies.join(", ")}${p.githubUrl ? `\nSource: ${p.githubUrl}` : ""}${p.liveUrl ? `\nLive: ${p.liveUrl}` : ""}
`;
  return `# ${SITE.name}

> ${SITE.summary}

- Website: ${SITE.url}
- Email: ${SITE.email}
- LinkedIn: ${SITE.linkedin}
- GitHub: ${SITE.github}
- Location: ${SITE.location} (open to relocation)

## Experience

${[...experiences]
  .sort(byRecency)
  .map(
    (e) => `### ${e.position}, ${e.company}

${e.location} · ${dates(e)}

${e.summary}

${e.description.map((d) => `- ${d}`).join("\n")}

Technologies: ${e.technologies.join(", ")}
`,
  )
  .join("\n")}
## Education

${EDUCATION.map((e) => `### ${e.degree}, ${e.school}\n\n${e.meta}\n\n${e.detail}\n`).join("\n")}
## Skills

${skills.map((s) => `- ${s.category}: ${s.items.join(", ")}`).join("\n")}

## Domains and projects

${GROUPS.map(
  (g) => `## ${g.label}

${g.tagline} ${g.description}

${projectsIn(g.id).map(proj).join("\n")}`,
).join("\n")}`;
}

const robotsTxt =
  () => `# Search engines and AI crawlers are welcome to read and cite this site.
User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${SITE.url}/sitemap.xml
`;

function sitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${ROUTE_META.map(
  (r) =>
    `  <url><loc>${abs(r.path)}</loc><lastmod>${today}</lastmod><priority>${r.path === "/" ? "1.0" : "0.8"}</priority></url>`,
).join("\n")}
</urlset>
`;
}

/* ---------- plugin ---------- */

/** Route path → file written in the build output (see the rewrites in vercel.json). */
export const fileFor = (p: string) =>
  p === "/" ? "index.html" : `${p.slice(1)}.html`;

export function seoPrerender(): Plugin {
  let outDir = "dist";
  return {
    name: "seo-prerender",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const template = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
      const shell = template
        .replace(/<title>[\s\S]*?<\/title>\s*/, "")
        .replace(/<meta\s+name="description"[\s\S]*?\/>\s*/, "")
        .replace(/<meta\s+property="og:[^"]*"[\s\S]*?\/>\s*/g, "");
      if (
        !shell.includes("<!--seo-head-->") ||
        !shell.includes('<div id="root"></div>')
      )
        throw new Error(
          "seo-prerender: index.html is missing its <!--seo-head--> marker or empty #root",
        );
      for (const route of ROUTE_META) {
        const html = shell
          .replace("<!--seo-head-->", headFor(route))
          .replace(
            '<div id="root"></div>',
            `<div id="root">${bodyFor(route)}</div>`,
          );
        fs.writeFileSync(path.join(outDir, fileFor(route.path)), html);
      }
      fs.writeFileSync(path.join(outDir, "robots.txt"), robotsTxt());
      fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemapXml());
      fs.writeFileSync(path.join(outDir, "llms.txt"), llmsTxt());
      fs.writeFileSync(path.join(outDir, "llms-full.txt"), llmsFullTxt());
    },
  };
}
