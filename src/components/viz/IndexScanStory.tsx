import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { buildJoinTrace, simulateArc, type Access } from "./arc";
import { BPlusTreeViz } from "./BPlusTreeViz";
import { loadGsap, PIN_QUERY } from "../../lib/scroll";

/*
 * The same index nested-loop join as the query demo, slowed down to one page access
 * per notch of scroll. On desktop the scene pins and scrolling is the play button;
 * on phones (and with reduced motion) nothing pins and a slider steps through it.
 */

const POOL = 4;
const SYS = (a = 1) => `rgb(var(--systems) / ${a})`;
const RESULT = {
  hit: { color: "--web", label: "buffer pool hit" },
  miss: { color: "--systems", label: "miss · read from disk" },
  ghost: { color: "--ml", label: "ghost hit · ARC adapts" },
} as const;

function caption(trace: Access[], step: number) {
  if (step === 0)
    return {
      title: "A query is about to run.",
      body: "Orders placed since 1 September, joined to their customers. The planner chose two B+ tree indexes. Scroll to run it one page access at a time.",
    };
  const a = trace[step - 1];
  const page = a.page;
  if (page === "ix:root")
    return {
      title: "Read the root.",
      body: "One page holds six separator keys. 09-01 is the fourth, so three of the seven leaves are ruled out without being read.",
    };
  if (page === "ix:L3")
    return {
      title: "Land on the first matching leaf.",
      body: "Leaf L3 starts at 09-01. This is the only descent the whole scan needs.",
    };
  if (page.startsWith("ix:L"))
    return {
      title: "Follow the sibling pointer.",
      body: `Leaves are linked left to right, so ${page.slice(3)} is one pointer hop away, not another trip down from the root.`,
    };
  if (page === "pk:root")
    return {
      title: "Probe customers by primary key.",
      body: "Each matching order looks up its customer, starting at the root of the customers index.",
    };
  if (page.startsWith("c:"))
    return {
      title: `Customer leaf ${page}.`,
      body: "A few customers place most orders, so their leaves get hit again and again. That's why the buffer pool keeps them.",
    };
  if (a.tuples)
    return {
      title: `Fetch heap page ${page}.`,
      body: "The leaf only stores where rows live. The rows themselves sit in heap pages.",
    };
  return {
    title: `Back to ${page} for the total.`,
    body: "Late materialization: o.total is read only for rows that survived the join.",
  };
}

export function IndexScanStory() {
  const trace = useMemo(buildJoinTrace, []);
  const snaps = useMemo(() => simulateArc(trace, POOL), [trace]);
  const last = snaps.length - 1;
  const scene = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [pin, setPin] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(PIN_QUERY);
    const update = () => setPin(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!pin || !scene.current) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    loadGsap().then(({ gsap, ScrollTrigger }) => {
      if (cancelled || !scene.current) return;
      const ctx = gsap.context(() => {
        ScrollTrigger.create({
          trigger: scene.current,
          start: "top top",
          // about a screen and a half of scrolling for the whole scan
          end: "+=150%",
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => setStep(Math.round(self.progress * last)),
        });
      });
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      revert?.();
    };
  }, [pin, last]);

  const snap = snaps[step];
  const stats = snaps.slice(1, step + 1).reduce(
    (acc, s) => {
      acc[s.result!]++;
      return acc;
    },
    { hit: 0, miss: 0, ghost: 0 },
  );
  const done = step === last;
  const c = done
    ? {
        title: "Query done.",
        body: `${last} page reads to answer it, and ${stats.hit} of them never touched disk. One descent, a walk along the leaves, and a hot set the buffer pool learned to keep.`,
      }
    : caption(trace, step);
  const result = step > 0 && snap.result ? RESULT[snap.result] : null;

  return (
    <div
      ref={scene}
      className="flex min-h-[100svh] flex-col justify-center pb-10 pt-24 lg:pt-[84px]"
    >
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:gap-12">
        {/* narrative */}
        <div className="min-w-0">
          <p
            className="text-sm font-extrabold uppercase tracking-[0.14em]"
            style={{ color: SYS() }}
          >
            Slow motion · one index scan
          </p>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-fg sm:text-[2.6rem] sm:leading-[1.1]">
            {pin ? "Scroll to run the query." : "Step through the query."}
          </h2>

          <div className="mt-6 min-h-[9.5rem]" aria-live="polite">
            <motion.div
              key={c.title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <p className="text-xl font-extrabold text-fg">{c.title}</p>
              <p className="mt-2 text-base leading-relaxed text-muted sm:text-lg">
                {c.body}
              </p>
            </motion.div>
          </div>

          <div className="mt-4 flex items-center gap-3 font-mono text-xs text-muted">
            <span className="tabular-nums">
              access {String(step).padStart(2, "0")}/{last}
            </span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${(step / last) * 100}%`,
                  background: SYS(),
                }}
              />
            </span>
          </div>
        </div>

        {/* the indexes, driven by the step */}
        <div className="card min-w-0 p-5 sm:p-6">
          {!pin && (
            <input
              type="range"
              min={0}
              max={last}
              value={step}
              onChange={(e) => setStep(Number(e.target.value))}
              aria-label="Page access"
              className="mb-5 w-full"
              style={{ accentColor: SYS() }}
            />
          )}
          <BPlusTreeViz
            trace={trace}
            step={step}
            frames={snap.frames}
            executing={step > 0}
            resultColor={result ? `rgb(var(${result.color}))` : undefined}
          />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-t hairline pt-4">
            <span className="eyebrow">Buffer pool · {POOL} frames</span>
            <div className="flex gap-1.5">
              {snap.frames.map((page, i) => (
                <span
                  key={i}
                  className="grid h-7 w-14 place-items-center rounded-md border font-mono text-[11px]"
                  style={{
                    borderColor:
                      page && page === snap.access?.page && result
                        ? `rgb(var(${result.color}))`
                        : "rgb(var(--line) / var(--line-alpha))",
                    color: page ? "rgb(var(--fg))" : "rgb(var(--subtle))",
                  }}
                >
                  {page ?? "·"}
                </span>
              ))}
            </div>
            <span
              className="font-mono text-xs font-semibold"
              style={{
                color: result
                  ? `rgb(var(${result.color}))`
                  : "rgb(var(--subtle))",
              }}
            >
              {result ? result.label : "idle"}
            </span>
            <span className="ml-auto font-mono text-xs text-muted tabular-nums">
              {stats.hit} hit · {stats.miss} miss · {stats.ghost} ghost
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
