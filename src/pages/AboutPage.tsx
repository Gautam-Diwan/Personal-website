import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link } from "@tanstack/react-router";
import {
  animate,
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Compass,
  GraduationCap,
  Hand,
  LayoutGrid,
  Linkedin,
  Mail,
  Star,
  Wrench,
} from "lucide-react";
import {
  usePortfolio,
  projectsInGroup,
  projectGroups,
  type Project,
} from "../lib/content";
import { GROUPS, GROUP_BY_ID, type GroupId } from "../lib/groups";
import { ease, fadeUp, stagger } from "../lib/motion";
import { HOME, milesBetween, useVisitorGeo } from "../lib/geo";
import { playPop } from "../lib/sound";
import { getScrollVelocity } from "../lib/scroll";
import { DenoiseText } from "../components/DenoiseText";
import {
  Heading,
  PageContainer,
  Reveal,
  RevealItem,
  Skeleton,
} from "../components/ui";
import { CareerStrip } from "../components/CareerStrip";
import { FeaturedGrid } from "../components/FeaturedGrid";
import { SectionIndex, type IndexSection } from "../components/SectionIndex";
import { TechLogo } from "../components/TechLogo";
import { useDarkMode } from "../contexts/DarkModeContext";
import { brandColor, iconFor } from "../lib/techIcons";

const LocationMap = lazy(() => import("../components/LocationMap"));

/* ---------- small building blocks ---------- */

/** Inline link to a domain page, colored like that domain (used inside prose). */
function DomainLink({
  id,
  children,
}: {
  id: GroupId;
  children: React.ReactNode;
}) {
  const g = GROUP_BY_ID[id];
  return (
    <Link
      to={g.path}
      onClick={() => playPop(1)}
      className="font-bold underline decoration-2 underline-offset-4 transition-[text-decoration-thickness] hover:decoration-[3px]"
      style={{
        color: `rgb(var(${g.cssVar}))`,
        textDecorationColor: `rgb(var(${g.cssVar}) / 0.45)`,
      }}
    >
      {children}
    </Link>
  );
}

/** Hand-drawn squiggle arrow pointing at the photo. */
function Squiggle({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 60"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 50 C 22 10, 40 58, 58 26 S 92 6, 112 22"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M100 12 L113 22 L99 30"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const textLink =
  "inline-flex items-center gap-2 text-base font-bold text-fg underline decoration-fg/30 decoration-2 underline-offset-4 hover:decoration-fg";

/* ---------- hero ---------- */

function Hero() {
  return (
    <section
      id="intro"
      className="overflow-x-clip pb-16 pt-28 md:pb-24 md:pt-36"
    >
      <PageContainer className="grid items-center gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <motion.div
          initial="hidden"
          animate="show"
          variants={stagger(0.08, 0.05)}
          className="order-2 lg:order-1"
        >
          <motion.h1
            variants={fadeUp}
            className="text-[clamp(2.8rem,7vw,5.2rem)] font-black leading-[1.02] tracking-[-0.03em] text-fg"
          >
            Hi there! I&rsquo;m{" "}
            <span style={{ color: "rgb(var(--accent))" }}>
              <DenoiseText text="Gautam" delay={300} />
            </span>
            .
          </motion.h1>

          <motion.div
            variants={fadeUp}
            className="mt-7 max-w-[40rem] space-y-5 text-lg leading-relaxed text-fg/90 sm:text-xl sm:leading-relaxed"
          >
            <p>
              I&rsquo;m a software engineer finishing my{" "}
              <strong className="font-bold text-fg">
                Master of Software Engineering – Scalable Systems
              </strong>{" "}
              at <strong className="font-bold text-fg">Carnegie Mellon</strong>{" "}
              (GPA 4.14 / 4.33), graduating in December 2026.
            </p>
            <p>
              I build products end to end, and I don&rsquo;t treat the layers as
              separate careers: full-stack products on the{" "}
              <DomainLink id="web">Web</DomainLink>, the backends and
              infrastructure under them in{" "}
              <DomainLink id="systems">Systems</DomainLink>, LLM agents that
              survive production in <DomainLink id="ai">AI</DomainLink>, and
              models made fast in <DomainLink id="ml">ML</DomainLink>.
            </p>
            <p>
              Four startups taught me the rest: own the outcome, not just the
              ticket; know why a feature matters to the business before building
              it; and ship it right the first time.
            </p>
            <p className="text-muted">
              Right now I&rsquo;m a Software Developer on a Carnegie Mellon
              practicum with RedZone Robotics, and I&rsquo;m looking for
              full-time software engineering roles.
            </p>
          </motion.div>

          <motion.div
            variants={fadeUp}
            className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4"
          >
            <a
              href="mailto:gautam.diwan.work@gmail.com"
              onClick={() => playPop(1.1)}
              className="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-base font-extrabold transition-transform hover:-translate-y-0.5 active:translate-y-0"
              style={{
                background: "rgb(var(--accent))",
                color: "rgb(var(--bg))",
              }}
            >
              <Mail size={18} /> Email me
            </a>
            <a
              href="https://github.com/Gautam-Diwan"
              target="_blank"
              rel="noreferrer"
              className={textLink}
            >
              <TechLogo name="GitHub" size={18} /> GitHub
            </a>
            <a
              href="https://linkedin.com/in/gautamdiwan"
              target="_blank"
              rel="noreferrer"
              className={textLink}
            >
              <Linkedin size={18} style={{ color: "#0A66C2" }} /> LinkedIn
            </a>
            <a href="#work" className={textLink}>
              See my work <ArrowRight size={16} />
            </a>
          </motion.div>
        </motion.div>

        <motion.figure
          initial={{ opacity: 0, rotate: 4, y: 20 }}
          animate={{ opacity: 1, rotate: -3, y: 0 }}
          transition={{ duration: 0.9, ease, delay: 0.25 }}
          whileHover={{ rotate: 0, scale: 1.015 }}
          className="relative order-1 mx-auto w-[min(72vw,340px)] lg:order-2 lg:w-full lg:max-w-[420px]"
        >
          <div
            className="absolute inset-0 translate-x-4 translate-y-4 rounded-[10px]"
            style={{ background: "rgb(var(--accent))" }}
            aria-hidden="true"
          />
          <img
            src="/gautam.jpg"
            alt="Gautam Diwan in a suit, smiling, in a Carnegie Mellon atrium"
            width={800}
            height={1000}
            className="relative block aspect-[4/5] w-full rounded-[10px] border-[3px] object-cover"
            style={{ borderColor: "rgb(var(--fg))" }}
          />
          <figcaption
            className="absolute -left-10 bottom-12 hidden -rotate-6 items-center gap-1 font-extrabold sm:flex"
            style={{ color: "rgb(var(--ai))" }}
          >
            <span
              className="rounded-md px-2 py-1 text-base"
              style={{ background: "rgb(var(--bg))" }}
            >
              that&rsquo;s me!
            </span>
            <Squiggle className="h-8 w-16" />
          </figcaption>
        </motion.figure>
      </PageContainer>
    </section>
  );
}

/* ---------- location ---------- */

function Location() {
  const geo = useVisitorGeo();
  const ref = useRef<HTMLDivElement>(null);
  const near = useInView(ref, { once: true, margin: "200px" });
  const miles = geo ? Math.round(milesBetween(HOME, geo)) : null;
  const km = miles !== null ? Math.round(miles * 1.60934) : null;

  return (
    <section className="py-14 md:py-20">
      <PageContainer>
        <Reveal className="max-w-[46rem]">
          <RevealItem>
            <p
              className="text-2xl font-bold leading-snug text-fg sm:text-[1.85rem] sm:leading-snug"
              aria-live="polite"
            >
              {geo === undefined ? (
                <>I&rsquo;m in {HOME.label}.</>
              ) : miles !== null && miles < 25 ? (
                <>
                  I&rsquo;m in {HOME.label}, and according to your IP address,{" "}
                  <span style={{ color: "rgb(var(--accent))" }}>
                    so are you
                  </span>
                  . Coffee?
                </>
              ) : miles !== null ? (
                <>
                  I&rsquo;m in {HOME.label}, roughly{" "}
                  <span style={{ color: "rgb(var(--accent))" }}>
                    {miles.toLocaleString()} miles
                  </span>{" "}
                  {geo?.country && geo.country !== "US" && (
                    <span className="text-muted">
                      ({km!.toLocaleString()} km){" "}
                    </span>
                  )}
                  away from your current location, according to your IP address.
                </>
              ) : (
                <>
                  I&rsquo;m in {HOME.label}, and happy to relocate: San
                  Francisco, New York, and Seattle are all on the table.
                </>
              )}
            </p>
          </RevealItem>
        </Reveal>
        <div ref={ref} className="mt-8 min-h-[200px]">
          {near && geo !== undefined && (
            <Suspense fallback={<Skeleton className="aspect-[96/46] w-full" />}>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6 }}
              >
                <LocationMap visitor={geo} />
              </motion.div>
            </Suspense>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">
          Your location is approximate, comes from your IP address via Vercel,
          and is never stored.
        </p>
      </PageContainer>
    </section>
  );
}

/* ---------- stats ---------- */

function Counter({
  to,
  decimals = 0,
  prefix = "",
  suffix = "",
}: {
  to: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => prefix + v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, to, { duration: 1.6, ease });
    return () => c.stop();
  }, [inView, to, mv]);
  return <motion.span ref={ref}>{text}</motion.span>;
}

function Stats({ projectCount }: { projectCount: number }) {
  const stats = [
    {
      node: <Counter to={4} />,
      label: "startups",
      color: "--accent",
    },
    {
      node: <Counter to={3} suffix="k+" />,
      label: "users on billing I architected",
      color: "--web",
    },
    {
      node: <Counter to={50} prefix="~" suffix="%" />,
      label: "less agent runtime",
      color: "--ai",
    },
    {
      node: <Counter to={projectCount} />,
      label: "projects shipped",
      color: "--systems",
    },
  ];
  return (
    <PageContainer className="py-12 md:py-16">
      <Reveal className="grid grid-cols-2 gap-y-10 md:grid-cols-4">
        {stats.map((s, i) => (
          <RevealItem
            key={i}
            className={`px-4 md:px-6 ${i % 2 ? "border-l hairline" : ""} ${i === 2 ? "md:border-l" : ""}`}
          >
            <div
              className="text-5xl font-black tracking-tight md:text-6xl"
              style={{ color: `rgb(var(${s.color}))` }}
            >
              {s.node}
            </div>
            <div className="mt-2 text-base font-semibold text-fg">
              {s.label}
            </div>
          </RevealItem>
        ))}
      </Reveal>
    </PageContainer>
  );
}

/* ---------- logo marquee (plain logos, no pills) ---------- */

const MARQUEE = [
  "TypeScript",
  "React",
  "Python",
  "Go",
  "Postgres",
  "AWS",
  "Docker",
  "Kubernetes",
  "FastAPI",
  "Kafka",
  "LangGraph",
  "Claude",
  "C++",
  "CUDA",
  "PyTorch",
  "Terraform",
  "GCP",
  "MongoDB",
  "OpenAI",
  "Apache TVM",
  "MLX",
  "Hugging Face",
  "DuckDB",
  "Polars",
  "Grafana",
];

/**
 * Drifts slowly on its own; scrolling speeds it up, flips its direction to follow
 * the scroll, and leans it into the motion. Reduced motion keeps the plain CSS loop.
 */
function useScrollMarquee(reduced: boolean) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = track.current;
    if (reduced || !el) return;
    let raf = 0;
    let running = false;
    let last = 0;
    let x = 0;
    let boost = 0;
    let skew = 0;
    let dir = -1;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const v = getScrollVelocity();
      if (v !== 0) dir = v > 0 ? -1 : 1;
      const k = (rate: number) => 1 - Math.exp(-dt * rate);
      boost += (Math.min(Math.abs(v) * 16, 1100) - boost) * k(5);
      skew += (Math.max(-9, Math.min(9, -v * 0.3)) - skew) * k(8);
      x += dir * (45 + boost) * dt;
      const half = el.scrollWidth / 2;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      el.style.transform = `translate3d(${x}px,0,0) skewX(${skew}deg)`;
      raf = requestAnimationFrame(tick);
    };
    // only animate while the strip is on screen
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else if (!e.isIntersecting && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [reduced]);
  return track;
}

function Marquee() {
  const { isDark } = useDarkMode();
  const reduced = !!useReducedMotion();
  const track = useScrollMarquee(reduced);
  return (
    <div className="relative overflow-hidden border-y hairline py-6 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      <div
        ref={track}
        className={`flex w-max items-center gap-12 pr-12 will-change-transform ${reduced ? "animate-marquee" : ""}`}
      >
        {[...MARQUEE, ...MARQUEE].map((t, i) => {
          const icon = iconFor(t);
          return (
            <span
              key={i}
              className="flex items-center gap-3 text-lg font-bold"
              style={{ color: icon ? brandColor(icon, isDark) : undefined }}
            >
              <TechLogo name={t} size={26} />
              <span className="text-fg">{t}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- domains as rows ---------- */

function Domains({ projects }: { projects: Project[] }) {
  return (
    <PageContainer className="py-14 md:py-20">
      <div id="work" className="scroll-mt-24" />
      <Heading kicker="One engineer, four disciplines">What I work on</Heading>
      <Reveal>
        <ul className="border-t hairline">
          {GROUPS.map((g, i) => {
            // Pin-aware ordering: BusTub leads Systems everywhere it is listed
            const list = projectsInGroup(projects, g.id);
            const Icon = g.icon;
            return (
              <RevealItem key={g.id} className="border-b hairline">
                <Link
                  to={g.path}
                  onClick={() => playPop(0.9 + i * 0.08)}
                  className="group grid gap-3 py-7 transition-colors md:grid-cols-[3rem_1.1fr_1.5fr_2rem] md:items-center md:gap-6 md:px-3 md:hover:bg-fg/[0.035]"
                >
                  <span
                    className="font-mono text-sm font-bold"
                    style={{ color: `rgb(var(${g.cssVar}))` }}
                  >
                    0{i + 1}
                  </span>
                  <div>
                    <h3
                      className="flex items-center gap-2.5 text-2xl font-black tracking-tight"
                      style={{ color: `rgb(var(${g.cssVar}))` }}
                    >
                      <Icon size={22} /> {g.label}
                    </h3>
                    <p className="mt-1 text-base text-muted">{g.tagline}</p>
                  </div>
                  <p className="text-base leading-relaxed text-fg">
                    {list.slice(0, 3).map((p, j) => (
                      <span key={p._id}>
                        {j > 0 && <span className="text-subtle"> · </span>}
                        <span className={j === 0 ? "font-bold" : ""}>
                          {p.title}
                        </span>
                      </span>
                    ))}
                    {list.length > 3 && (
                      <span className="text-subtle">
                        {" "}
                        · +{list.length - 3} more
                      </span>
                    )}
                  </p>
                  <ArrowRight
                    size={22}
                    className="hidden text-fg transition-transform duration-300 group-hover:translate-x-1 md:block"
                  />
                </Link>
              </RevealItem>
            );
          })}
        </ul>
      </Reveal>
    </PageContainer>
  );
}

/* ---------- how I work (beyond the code) ---------- */

const PRINCIPLES = [
  {
    title: "Own the outcome",
    body: "At early-stage startups there is rarely someone to hand things off to. I took a Web3 product from an MVC monolith to Dockerized microservices on AWS ECS and set up its CI/CD myself, so it would hold up under traffic spikes.",
    color: "--accent",
  },
  {
    title: "Know why it matters to the business",
    body: "I've built ideal customer profiles, sized cohorts, and run 500+ outreaches that put a potential $75k+ into the MQL stage. Knowing how a company makes money changes what I choose to build first.",
    color: "--web",
  },
  {
    title: "Build it right, and efficiently",
    body: "Cost and reliability are part of the spec. I cut LLM cost 40–50% with caching and structured outputs, added checkpoint resume and circuit breakers, and wrote tests proving exactly one refund succeeds under parallel attempts.",
    color: "--systems",
  },
  {
    title: "Work across the table",
    body: "I've worked directly with product leadership on a core architecture migration, and studied Product Management, Agile, and Software Project Management at Carnegie Mellon. I can talk shop with sales, product, and engineering.",
    color: "--ai",
  },
];

function HowIWork() {
  return (
    <PageContainer id="how-i-work" className="py-14 md:py-20">
      <Heading kicker="Beyond the code" color="--accent">
        How I work
      </Heading>
      <Reveal className="border-t hairline">
        {PRINCIPLES.map((p) => (
          <RevealItem
            key={p.title}
            className="grid gap-2 border-b hairline py-7 md:grid-cols-[1fr_1.6fr] md:gap-10"
          >
            <h3
              className="text-2xl font-black tracking-tight"
              style={{ color: `rgb(var(${p.color}))` }}
            >
              {p.title}
            </h3>
            <p className="text-lg leading-relaxed text-fg">{p.body}</p>
          </RevealItem>
        ))}
      </Reveal>
    </PageContainer>
  );
}

/* ---------- selected work as a numbered list ---------- */

function Featured({ projects }: { projects: Project[] }) {
  return (
    <PageContainer id="selected-work" className="py-14 md:py-20">
      <Heading kicker="Selected work" color="--ai">
        Things I&rsquo;m proud of
      </Heading>
      <FeaturedGrid projects={projects} />
    </PageContainer>
  );
}

/* ---------- toolkit + education (plain columns) ---------- */

function Toolkit({ skills }: { skills: { category: string; name: string }[] }) {
  const byCat = skills.reduce<Record<string, string[]>>((acc, s) => {
    (acc[s.category] ??= []).push(s.name);
    return acc;
  }, {});
  return (
    <PageContainer id="toolkit" className="py-14 md:py-20">
      <Heading kicker="Toolkit" color="--web">
        What I build with
      </Heading>
      <Reveal className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(byCat).map(([cat, items]) => (
          <RevealItem key={cat}>
            <h3 className="border-b hairline pb-2 text-lg font-black text-fg">
              {cat}
            </h3>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {items.map((s) => (
                <li
                  key={s}
                  className="flex items-center gap-2 text-base font-medium text-fg"
                >
                  {iconFor(s) ? (
                    <TechLogo name={s} size={17} />
                  ) : (
                    <span
                      className="mx-[5px] h-1.5 w-1.5 rounded-full bg-subtle"
                      aria-hidden="true"
                    />
                  )}
                  {s}
                </li>
              ))}
            </ul>
          </RevealItem>
        ))}
      </Reveal>
    </PageContainer>
  );
}

function Education() {
  const rows = [
    {
      school: "Carnegie Mellon University",
      degree: "Master of Software Engineering – Scalable Systems",
      meta: "Pittsburgh, PA · GPA 4.14 / 4.33 · Expected December 2026",
      detail:
        "Software Architectures, Database Systems (15-645), API Design, DevOps, Product Management, ML Systems (15-642), Machine Learning with Large Datasets (10-805), Diffusion and Flow Matching (10-799, A+).",
      color: "--accent",
      // Official marks from Wikimedia Commons (public domain); shown on a white plate so the
      // brand colors keep their contrast in dark mode too
      logo: {
        src: "/logos/cmu-wordmark.svg",
        width: 179,
        height: 16,
        h: "h-[18px] sm:h-[22px]",
      },
    },
    {
      school: "Thapar Institute of Engineering and Technology",
      degree: "B.E. Computer Engineering, Conversational AI specialization",
      meta: "Patiala, India · June 2023",
      detail: "NLP, speech processing, data science, and machine learning.",
      color: "--ml",
      logo: {
        src: "/logos/thapar.png",
        width: 800,
        height: 139,
        h: "h-8 sm:h-9",
      },
    },
  ];
  return (
    <PageContainer id="education" className="py-14 md:py-20">
      <Heading kicker="Education" color="--ml">
        Where I studied
      </Heading>
      <Reveal className="border-t hairline">
        {rows.map((r) => (
          <RevealItem
            key={r.school}
            className="grid gap-2 border-b hairline py-7 md:grid-cols-[1fr_1.3fr] md:gap-10"
          >
            <div>
              <div className="mb-4 inline-flex items-center rounded-lg bg-white px-4 py-3 shadow-sm ring-1 ring-black/10">
                <img
                  src={r.logo.src}
                  alt={`${r.school} logo`}
                  width={r.logo.width}
                  height={r.logo.height}
                  loading="lazy"
                  className={`${r.logo.h} w-auto`}
                />
              </div>
              <h3
                className="text-2xl font-black tracking-tight"
                style={{ color: `rgb(var(${r.color}))` }}
              >
                {r.school}
              </h3>
              <p className="mt-1 text-sm font-semibold text-muted">{r.meta}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-fg">{r.degree}</p>
              <p className="mt-1 text-base leading-relaxed text-muted">
                {r.detail}
              </p>
            </div>
          </RevealItem>
        ))}
      </Reveal>
    </PageContainer>
  );
}

function Contact() {
  return (
    <PageContainer id="contact" className="py-16 md:py-24">
      <Reveal className="max-w-[44rem]">
        <RevealItem>
          <h2 className="text-4xl font-black leading-tight tracking-tight text-fg sm:text-5xl">
            Looking for teams where engineers{" "}
            <span style={{ color: "rgb(var(--accent))" }}>own the outcome</span>
            .
          </h2>
        </RevealItem>
        <RevealItem>
          <p className="mt-5 text-lg leading-relaxed text-muted sm:text-xl">
            Software engineering roles across product, backend, platform, and
            AI, ideally on teams that move fast and care why. I graduate in
            December 2026, I&rsquo;m open to relocating, and my inbox is open.
          </p>
        </RevealItem>
        <RevealItem className="mt-8 flex flex-wrap items-center gap-6">
          <a
            href="mailto:gautam.diwan.work@gmail.com"
            onClick={() => playPop(1.1)}
            className="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-base font-extrabold transition-transform hover:-translate-y-0.5"
            style={{
              background: "rgb(var(--accent))",
              color: "rgb(var(--bg))",
            }}
          >
            gautam.diwan.work@gmail.com <ArrowUpRight size={17} />
          </a>
          <a
            href="https://linkedin.com/in/gautamdiwan"
            target="_blank"
            rel="noreferrer"
            className={textLink}
          >
            <Linkedin size={18} style={{ color: "#0A66C2" }} /> Connect on
            LinkedIn
          </a>
        </RevealItem>
      </Reveal>
    </PageContainer>
  );
}

/* ---------- page ---------- */

const PAGE_SECTIONS: IndexSection[] = [
  { id: "intro", label: "Intro", icon: Hand, color: "--accent" },
  { id: "work", label: "What I work on", icon: LayoutGrid, color: "--accent" },
  { id: "how-i-work", label: "How I work", icon: Compass, color: "--accent" },
  { id: "selected-work", label: "Selected work", icon: Star, color: "--ai" },
  {
    id: "experience",
    label: "Experience",
    icon: Briefcase,
    color: "--systems",
  },
  { id: "toolkit", label: "Toolkit", icon: Wrench, color: "--web" },
  { id: "education", label: "Education", icon: GraduationCap, color: "--ml" },
  { id: "contact", label: "Contact", icon: Mail, color: "--accent" },
];

export function AboutPage() {
  const { projects, experiences, skills, loading } = usePortfolio();

  return (
    <>
      <SectionIndex sections={PAGE_SECTIONS} />
      <Hero />
      <Location />
      <Marquee />
      {loading || !projects || !experiences || !skills ? (
        <PageContainer className="space-y-4 py-20">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </PageContainer>
      ) : (
        <>
          <Stats projectCount={projects.length} />
          <Domains projects={projects} />
          <HowIWork />
          <Featured projects={projects} />
          <section id="experience">
            <CareerStrip experiences={experiences} />
          </section>
          <Toolkit skills={skills} />
          <Education />
          <Contact />
        </>
      )}
    </>
  );
}
