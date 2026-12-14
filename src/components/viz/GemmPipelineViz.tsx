import { useEffect, useMemo, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import { Pause, Play, Repeat } from "lucide-react";
import { K_TILES, VARIANTS, simulate, type Seg } from "./gemmPipeline";
import { GemmSmDiagram } from "./GemmSmDiagram";
import { GLOSSARY } from "./gemmGlossary";

/*
 * The ten-step Blackwell GEMM from CMU 15-642, replayed on one SM. Top to
 * bottom: step tabs and playback; what this step changed beside how busy the
 * tensor core is; the animated SM; the timeline it is drawn from. Auto-tour
 * walks every step hands-free. Hovering (or tapping) a unit or an underlined
 * term shows its definition beside the unit; the full glossary is folded below.
 */

const HORIZON = 72;
/** simulated time units per second of wall clock at 1× */
const UNITS_PER_SEC = 4;
const SPEEDS = [0.5, 1, 2];
/** tab labels: the full name is in the caption, so tabs stay short */
const SHORT: Record<string, string> = {
  sync: "Sync",
  tma: "TMA",
  pipe2: "2 stages",
  ws: "Warp-spec",
  pipe4: "4 stages",
  cluster: "2-CTA",
  final: "2 MMAs",
};
/** wide diagram's aspect (viewBox 820 × 244), for fitting it to the window */
const DIAGRAM_ASPECT = 820 / 244;
const C = {
  load: (a = 1) => `rgb(var(--web) / ${a})`,
  mma: (a = 1) => `rgb(var(--systems) / ${a})`,
  epi: (a = 1) => `rgb(var(--ml) / ${a})`,
  line: (a = 0.3) => `rgb(var(--line) / ${a})`,
};
const pct = (x: number) =>
  `${(Math.max(0, Math.min(x, HORIZON)) / HORIZON) * 100}%`;
const width = (s: Seg) =>
  `${((Math.min(s.end, HORIZON) - Math.max(s.start, 0)) / HORIZON) * 100}%`;
const visible = (s: Seg) => s.start < HORIZON && s.end > s.start;

export function GemmPipelineViz() {
  const reduced = useReducedMotion();
  // hands-free by default: start at step 1 and tour through every step
  const [vi, setVi] = useState(reduced ? 4 : 0);
  const [tour, setTour] = useState(!reduced);
  const [latency, setLatency] = useState(4);
  const v = VARIANTS[vi];

  const all = useMemo(
    () => VARIANTS.map((x) => simulate(x, latency, HORIZON)),
    [latency],
  );
  const sim = all[vi];

  // ---- shared clock ----
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [t, setTState] = useState(reduced ? 20 : 0);
  const tRef = useRef(t);
  const setT = (x: number) => {
    tRef.current = x;
    setTState(x);
  };
  const tourRef = useRef(tour);
  tourRef.current = tour;
  const [playing, setPlaying] = useState(!reduced);
  const [speed, setSpeed] = useState(1);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const focus = hover ?? pinned;
  const pin = (id: string) => setPinned((p) => (p === id ? null : id));
  const [cardW, setCardW] = useState(1000);
  const narrow = cardW < 640;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCardW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // restart the replay whenever the step or latency changes
  useEffect(() => {
    setT(0);
    if (!reduced) setPlaying(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vi, latency, reduced]);

  useEffect(() => {
    if (!playing || !inView) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      let next = tRef.current + dt * UNITS_PER_SEC * speed;
      if (next >= HORIZON) {
        next = 0;
        if (tourRef.current) setVi((i) => (i + 1) % VARIANTS.length);
      }
      setT(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, inView, speed]);

  const pick = (i: number) => {
    setTour(false);
    setVi(i);
  };
  const scrub = (x: number) => {
    setPlaying(false);
    setT(Math.max(0, Math.min(HORIZON - 0.01, x * HORIZON)));
  };
  const busy = Math.round(sim.busy * 100);
  const parts: [number, string, string][] = [
    [sim.busy, C.mma(), "computing"],
    [sim.waitData, C.load(0.8), "waiting on loads"],
    [sim.waitTmem, C.epi(0.85), "waiting on writeback"],
  ];

  return (
    <div ref={ref} className="card overflow-hidden">
      {/* ---------- 1. steps + playback ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b hairline px-4 py-3 sm:px-6">
        <div
          className="flex flex-wrap gap-1"
          role="tablist"
          aria-label="Optimization step"
        >
          {VARIANTS.map((x, i) => {
            const on = vi === i;
            return (
              <button
                key={x.id}
                role="tab"
                aria-selected={on}
                onClick={() => pick(i)}
                title={`${x.steps} · ${x.label}`}
                className="relative overflow-hidden rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors"
                style={{
                  color: on ? "rgb(var(--bg))" : C.mma(),
                  background: on ? C.mma() : "transparent",
                  borderColor: C.mma(on ? 1 : 0.4),
                }}
              >
                {SHORT[x.id]}
                <span className="ml-1.5 font-normal tabular-nums opacity-70">
                  {Math.round(all[i].busy * 100)}%
                </span>
                {tour && on && (
                  <span
                    className="absolute bottom-0 left-0 h-[3px]"
                    style={{
                      width: `${(t / HORIZON) * 100}%`,
                      background: "rgb(var(--bg) / 0.7)",
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold"
            style={{ color: C.mma(), borderColor: C.mma(0.5) }}
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
            {playing ? "Pause" : "Play"}
          </button>
          <div
            className="flex overflow-hidden rounded-lg border hairline"
            role="group"
            aria-label="Speed"
          >
            {SPEEDS.map((x) => (
              <button
                key={x}
                onClick={() => setSpeed(x)}
                aria-pressed={speed === x}
                className="px-2 py-1.5 font-semibold"
                style={{
                  background: speed === x ? C.line(0.12) : "transparent",
                  color: speed === x ? "rgb(var(--fg))" : undefined,
                }}
              >
                {x}×
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setTour((x) => !x);
              setPlaying(true);
            }}
            aria-pressed={tour}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold"
            style={{
              color: tour ? "rgb(var(--bg))" : C.mma(),
              background: tour ? C.mma() : "transparent",
              borderColor: C.mma(0.5),
            }}
            title="Play every step in order, one loop each"
          >
            <Repeat size={12} />
            Auto-tour
          </button>
        </div>
      </div>

      {/* ---------- 2. what changed + how busy ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-3 px-4 pt-4 sm:px-6">
        <div
          className="min-w-0 max-w-[46rem] flex-1 basis-[22rem]"
          aria-live="polite"
        >
          <p
            className="font-mono text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: C.mma() }}
          >
            {v.steps} · {v.label}
          </p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-fg/90">
            <Glossed
              text={v.change}
              focus={focus}
              onHover={setHover}
              onPin={pin}
            />
          </p>
        </div>
        <div className="w-full shrink-0 sm:w-56">
          <p className="flex items-baseline gap-2">
            <span
              className="font-mono text-4xl font-black leading-none tabular-nums"
              style={{ color: C.mma() }}
            >
              {busy}%
            </span>
            <span className="font-mono text-xs text-muted">
              tensor core busy
            </span>
          </p>
          <div className="mt-2.5 flex h-2 overflow-hidden rounded-full">
            {parts.map(([x, color], i) => (
              <span
                key={i}
                style={{
                  width: `${x * 100}%`,
                  background: color,
                  transition: "width .4s",
                }}
              />
            ))}
          </div>
          <ul className="mt-2 grid gap-0.5 font-mono text-[11px] text-muted">
            {parts.slice(1).map(([x, color, label]) => (
              <li key={label} className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-sm"
                  style={{ background: color }}
                />
                {label}
                <span className="ml-auto tabular-nums text-fg">
                  {Math.round(x * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ---------- 3. the SM ---------- */}
      <div className="px-3 pt-4 sm:px-6">
        <div
          className="mx-auto"
          style={
            narrow
              ? undefined
              : {
                  // fit the window: leave room for header, caption and timeline
                  maxWidth: `max(480px, calc((100svh - 440px) * ${DIAGRAM_ASPECT}))`,
                }
          }
        >
          <GemmSmDiagram
            v={v}
            sim={sim}
            t={t}
            narrow={narrow}
            focus={focus}
            onHover={setHover}
            onPin={pin}
          />
        </div>
      </div>

      {/* ---------- 4. timeline ---------- */}
      <div className="px-4 pb-4 pt-3 sm:px-6">
        <div>
          {sim.stages.map((rows, s) => (
            <Lane
              key={s}
              label={v.syncLoad ? "SMEM (sync)" : `SMEM stage ${s}`}
              height={10}
              t={t}
              onScrub={scrub}
            >
              {rows.map((r, j) => (
                <span key={j}>
                  {visible(r.load) && (
                    <Bar
                      seg={r.load}
                      style={{
                        background: `repeating-linear-gradient(135deg, ${C.load(0.75)} 0 3px, ${C.load(0.25)} 3px 6px)`,
                      }}
                      title={`tile ${r.load.tile}, k=${r.load.k}: ${v.syncLoad ? "threads copying" : "TMA load in flight"}`}
                    />
                  )}
                  {visible(r.ready) && (
                    <Bar
                      seg={r.ready}
                      style={{ background: C.load(0.35) }}
                      title={`tile ${r.ready.tile}, k=${r.ready.k}: data waiting in SMEM`}
                    />
                  )}
                  {visible(r.read) && (
                    <Bar
                      seg={r.read}
                      style={{ background: C.load(0.9) }}
                      title={`tile ${r.read.tile}, k=${r.read.k}: tensor core reading`}
                    />
                  )}
                </span>
              ))}
            </Lane>
          ))}
          <Lane label="Tensor core" height={18} strong t={t} onScrub={scrub}>
            {sim.mma.filter(visible).map((m, j) => (
              <Bar
                key={j}
                seg={m}
                style={{
                  background: C.mma(
                    (m.consumer ? 0.62 : 1) * (m.tile % 2 ? 0.72 : 1),
                  ),
                  boxShadow: "inset -1px 0 0 rgb(var(--tile))",
                }}
                title={`tile ${m.tile}, k=${m.k}${v.mma.length > 1 ? `, consumer ${m.consumer}` : ""}`}
              />
            ))}
          </Lane>
          <Lane label="Epilogue" height={12} t={t} onScrub={scrub}>
            {sim.epi.filter(visible).map((e, j) => (
              <Bar
                key={j}
                seg={e}
                style={{ background: C.epi(e.tile % 2 ? 0.6 : 0.9) }}
                title={`tile ${e.tile}: TMEM → registers → SMEM → TMA store`}
              />
            ))}
          </Lane>
          {/* axis */}
          <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <span />
            <div className="relative mt-1 h-4 font-mono text-[10px] text-muted">
              {[0, 24, 48, 72].map((t) => (
                <span
                  key={t}
                  className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                  style={{ left: pct(t) }}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Legend multi={v.mma.length > 1} sync={v.syncLoad} />
          <span className="font-mono text-[11px] text-muted">
            drag to scrub · hover a unit or underlined term to define it
          </span>
        </div>
      </div>

      {/* ---------- 5. reference, folded away ---------- */}
      <details className="group border-t hairline">
        <summary className="cursor-pointer list-none px-4 py-3 font-mono text-xs font-semibold text-fg sm:px-6">
          <span className="mr-2 inline-block transition-transform group-open:rotate-90">
            ›
          </span>
          Glossary ({GLOSSARY.length} terms), code, and model settings
        </summary>
        <div className="px-4 pb-5 sm:px-6">
          <code className="block overflow-x-auto whitespace-pre font-mono text-xs text-muted">
            {v.code}
          </code>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            A model, not a profiler trace: 1 time unit = one 128×128×64 tcgen05
            MMA, {v.tile} tile per CTA, K = {K_TILES} blocks of 64. The real
            kernel runs on a B200 across 148 SMs with 512×256 cluster tiles.
          </p>
          <label className="mt-3 flex items-center gap-2 font-mono text-xs text-muted">
            load latency
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={latency}
              onChange={(e) => setLatency(Number(e.target.value))}
              className="w-28 accent-[rgb(var(--web))]"
            />
            <span className="w-3 font-semibold tabular-nums text-fg">
              {latency}
            </span>
          </label>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {GLOSSARY.map((g) => {
              const hot = focus === g.id;
              return (
                <div
                  key={g.id}
                  onMouseEnter={() => setHover(g.id)}
                  onMouseLeave={() => setHover(null)}
                  className="rounded-lg px-3 py-2 transition-colors"
                  style={{
                    background: hot ? C.mma(0.12) : "transparent",
                    boxShadow: hot ? `inset 0 0 0 1.5px ${C.mma(0.6)}` : "none",
                  }}
                >
                  <dt className="font-mono text-xs font-bold text-fg">
                    {g.term}
                    {g.aka && (
                      <span className="ml-1.5 font-normal text-muted">
                        {g.aka}
                      </span>
                    )}
                  </dt>
                  <dd className="mt-0.5 text-[13px] leading-relaxed text-muted">
                    {g.def}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </details>
    </div>
  );
}

function Lane({
  label,
  height,
  strong,
  t,
  onScrub,
  children,
}: {
  label: string;
  height: number;
  strong?: boolean;
  t: number;
  onScrub: (fraction: number) => void;
  children: React.ReactNode;
}) {
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onScrub((e.clientX - r.left) / r.width);
  };
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 py-[2px] sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      <span
        className={`truncate text-right font-mono text-[11px] ${strong ? "font-semibold text-fg" : "text-muted"}`}
      >
        {label}
      </span>
      <div
        className="relative cursor-ew-resize touch-pan-y overflow-hidden rounded-[4px]"
        style={{ height, background: C.line(0.06) }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) at(e);
        }}
      >
        {children}
        {/* not yet played: dimmed */}
        <span
          className="pointer-events-none absolute inset-y-0 right-0"
          style={{ left: pct(t), background: "rgb(var(--tile) / 0.55)" }}
        />
        <span
          className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2"
          style={{ left: pct(t), background: "rgb(var(--fg))" }}
        />
      </div>
    </div>
  );
}

function Bar({
  seg,
  style,
  title,
}: {
  seg: Seg;
  style: React.CSSProperties;
  title: string;
}) {
  return (
    <span
      className="absolute inset-y-0"
      style={{ left: pct(seg.start), width: width(seg), ...style }}
      title={title}
    />
  );
}

function Legend({ multi, sync }: { multi: boolean; sync: boolean }) {
  const items: [React.CSSProperties, string][] = [
    [
      {
        background: `repeating-linear-gradient(135deg, ${C.load(0.75)} 0 3px, ${C.load(0.25)} 3px 6px)`,
      },
      sync ? "threads copying" : "TMA load in flight",
    ],
    [{ background: C.load(0.35) }, "data waiting"],
    [{ background: C.load(0.9) }, "being read by MMA"],
    [{ background: C.mma() }, multi ? "MMA, consumer 0" : "MMA"],
    ...(multi
      ? ([[{ background: C.mma(0.62) }, "MMA, consumer 1"]] as [
          React.CSSProperties,
          string,
        ][])
      : []),
    [{ background: C.epi(0.9) }, "writeback"],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
      {items.map(([style, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[2px]" style={style} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/* ---------- inline glossary: underline known terms in prose ---------- */

const TERMS: [RegExp, string][] = [
  [/^warp[- ]speciali[sz]\w*$/i, "warp-spec"],
  [/^tensor cores?$/i, "tensor-core"],
  [/^(shared memory|SMEM)$/i, "smem"],
  [/^mbarriers?$/i, "mbarrier"],
  [/^warpgroups?$/i, "warpgroup"],
  [/^warps?$/i, "warp"],
  [/^TMEM$/, "tmem"],
  [/^TMA$/, "tma"],
  [/^MMA$/, "mma"],
  [/^CTAs?$/, "cta"],
  [/^cta_group=2$/, "cluster"],
  [/^epilogue$/i, "epilogue"],
  [/^persistent$/i, "persistent"],
  [/^stages?$/i, "stage"],
];
const TERM_RE =
  /(warp[- ]speciali[sz]\w*|tensor cores?|shared memory|SMEM|mbarriers?|warpgroups?|warps?|TMEM|TMA|MMA|CTAs?|cta_group=2|epilogue|persistent|stages?)/gi;

function Glossed({
  text,
  focus,
  onHover,
  onPin,
}: {
  text: string;
  focus: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
}) {
  return (
    <>
      {text.split(TERM_RE).map((part, i) => {
        const id = i % 2 ? TERMS.find(([re]) => re.test(part))?.[1] : undefined;
        if (!id) return part;
        const hot = focus === id;
        return (
          <button
            key={i}
            type="button"
            onMouseEnter={() => onHover(id)}
            onMouseLeave={() => onHover(null)}
            onClick={() => onPin(id)}
            className="cursor-help underline decoration-dotted underline-offset-[3px]"
            style={{
              textDecorationColor: C.mma(0.7),
              color: hot ? C.mma() : undefined,
            }}
          >
            {part}
          </button>
        );
      })}
    </>
  );
}
