import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, MapPin } from "lucide-react";
import type { Experience } from "../lib/content";
import { loadGsap, PIN_QUERY } from "../lib/scroll";
import { ease } from "../lib/motion";
import { Heading, PageContainer } from "./ui";
import { TechPill } from "./TechLogo";
import { ExperienceTimeline } from "./ExperienceTimeline";

/*
 * Experience, told left to right. On desktop the section pins and scrolling down
 * slides the roles past, oldest first; each role's headline number counts up as
 * its card reaches the middle. Phones and reduced motion get the vertical timeline.
 */

type Stat = { n: number; prefix?: string; suffix?: string; label: string };

const STATS: [RegExp, Stat][] = [
  [
    /RedZone/,
    {
      n: 11,
      suffix: "×",
      label: "faster 360° render on Apple Silicon than the CPU baseline",
    },
  ],
  [
    /Skilly/,
    {
      n: 2,
      prefix: "~",
      suffix: "×",
      label: "faster research agent, at 40–50% lower LLM cost",
    },
  ],
  [
    /HCode/,
    {
      n: 3000,
      suffix: "+",
      label: "users on the Stripe billing I architected",
    },
  ],
  [
    /KDataScience/,
    {
      n: 2,
      prefix: "~",
      suffix: "×",
      label: "faster app after moving to client-side rendering",
    },
  ],
  [/NIIT/, { n: 500, suffix: "k+", label: "users served in under 100 ms" }],
];

const statFor = (company: string) =>
  STATS.find(([re]) => re.test(company))?.[1];
const fmt = (s: Stat, v: number) =>
  `${s.prefix ?? ""}${Math.round(v).toLocaleString("en-US")}${s.suffix ?? ""}`;
const short = (d: string) => d.replace(/(\w{3})\w* (\d{4})/, "$1 $2");

function usePinMode() {
  const [pin, setPin] = useState(
    () => typeof window !== "undefined" && window.matchMedia(PIN_QUERY).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(PIN_QUERY);
    const update = () => setPin(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return pin;
}

const heading = (
  <Heading kicker="Experience" color="--systems">
    Where I&rsquo;ve worked
  </Heading>
);

export function CareerStrip({ experiences }: { experiences: Experience[] }) {
  const pin = usePinMode();
  const scene = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [details, setDetails] = useState(false);
  const ordered = [...experiences].sort(
    (a, b) => (a.sortKey ?? 0) - (b.sortKey ?? 0),
  );

  useEffect(() => {
    if (!pin) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    loadGsap().then(({ gsap }) => {
      const el = scene.current;
      if (cancelled || !el || !track.current || !viewport.current) return;
      const t = track.current;
      const v = viewport.current;
      const distance = () => Math.max(0, t.scrollWidth - v.clientWidth);
      const ctx = gsap.context(() => {
        const slide = gsap.to(t, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: el,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: true, // Lenis already smooths the scroll; no second layer of lag
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) =>
              bar.current &&
              (bar.current.style.transform = `scaleX(${self.progress})`),
          },
        });
        // count each headline number up as its card reaches the middle
        t.querySelectorAll<HTMLElement>("[data-count]").forEach((num) => {
          const stat = statFor(num.dataset.count ?? "");
          if (!stat) return;
          const card = num.closest("li");
          const o = { v: 0 };
          num.textContent = fmt(stat, 0);
          gsap.to(o, {
            v: stat.n,
            duration: 1.1,
            ease: "power2.out",
            onUpdate: () => (num.textContent = fmt(stat, o.v)),
            scrollTrigger: {
              trigger: card,
              containerAnimation: slide,
              start: "left 75%",
              toggleActions: "play none none none",
            },
          });
        });
      }, el);
      revert = () => {
        ctx.revert();
        // put the final numbers back for the non-pinned layout
        t.querySelectorAll<HTMLElement>("[data-count]").forEach((num) => {
          const stat = statFor(num.dataset.count ?? "");
          if (stat) num.textContent = fmt(stat, stat.n);
        });
      };
    });
    return () => {
      cancelled = true;
      revert?.();
    };
  }, [pin, experiences]);

  if (!pin)
    return (
      <PageContainer className="py-14 md:py-20">
        {heading}
        <ExperienceTimeline experiences={experiences} />
      </PageContainer>
    );

  return (
    <>
      <div
        ref={scene}
        className="flex min-h-[100svh] flex-col justify-center pb-8 pt-[84px]"
      >
        <PageContainer className="w-full">
          {heading}
          <div
            ref={viewport}
            className="-mx-2 overflow-hidden px-2 py-2 [mask-image:linear-gradient(90deg,transparent,black_2.5%,black_92%,transparent)]"
          >
            <ol ref={track} className="flex w-max gap-6 pr-16">
              {ordered.map((exp, i) => {
                const stat = statFor(exp.company);
                return (
                  <li
                    key={exp._id}
                    className="card flex w-[400px] shrink-0 flex-col p-6"
                  >
                    <div className="flex items-baseline justify-between gap-4 font-mono text-xs text-subtle">
                      <span>
                        {short(exp.startDate)} →{" "}
                        {short(exp.endDate ?? "Present")}
                      </span>
                      <span>0{i + 1}</span>
                    </div>
                    <h3 className="mt-3 text-2xl font-black tracking-tight text-fg">
                      {exp.company}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">
                      {exp.position}
                    </p>
                    {stat && (
                      <div className="mt-5">
                        <div
                          data-count={exp.company}
                          className="text-4xl font-black tabular-nums tracking-tight"
                          style={{ color: "rgb(var(--systems))" }}
                        >
                          {fmt(stat, stat.n)}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-fg">
                          {stat.label}
                        </p>
                      </div>
                    )}
                    {exp.summary && (
                      <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted">
                        {exp.summary}
                      </p>
                    )}
                    <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-5">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-subtle">
                        <MapPin size={11} /> {exp.location}
                      </span>
                      {exp.technologies.slice(0, 4).map((t) => (
                        <TechPill key={t} name={t} size="sm" />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="mt-6 flex items-center gap-4 font-mono text-xs text-muted">
            <span>{short(ordered[0]?.startDate ?? "")}</span>
            <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-fg/10">
              <span
                ref={bar}
                className="block h-full origin-left rounded-full bg-gradient-to-r from-accent via-ml to-systems"
                style={{ transform: "scaleX(0)" }}
              />
            </span>
            <span>Now</span>
          </div>
        </PageContainer>
      </div>

      <PageContainer className="pb-14 md:pb-20">
        <button
          onClick={() => setDetails((d) => !d)}
          aria-expanded={details}
          className="inline-flex items-center gap-2 text-base font-bold text-fg underline decoration-fg/30 decoration-2 underline-offset-4 hover:decoration-fg"
        >
          {details ? "Hide" : "Show"} full role details
          <ChevronDown
            size={16}
            className={`transition-transform duration-300 ${details ? "rotate-180" : ""}`}
          />
        </button>
        <AnimatePresence initial={false}>
          {details && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.45, ease }}
              className="overflow-hidden"
            >
              <div className="pt-8">
                <ExperienceTimeline experiences={experiences} compact />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </PageContainer>
    </>
  );
}
