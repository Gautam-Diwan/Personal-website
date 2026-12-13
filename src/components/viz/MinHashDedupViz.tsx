import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  buckets,
  candidateProb,
  hashKeys,
  jaccard,
  matchingBands,
  orderedShingles,
  propagate,
  shingle,
  signature,
  starEdges,
  survivors,
} from "./minhash";

/*
 * The CMU 10-805 HW4 deduplication pipeline on eight short documents:
 * shingles -> MinHash signatures -> banded LSH buckets -> star edges ->
 * min-label propagation -> one survivor per connected component.
 * Everything is computed live, so editing a document moves every stage.
 */

const ML = (a = 1) => `rgb(var(--ml) / ${a})`;
const LINE = (a = 0.3) => `rgb(var(--line) / ${a})`;
const K = 5;

const DOCS = [
  {
    name: "bike lanes",
    text: "City council approves new protected bike lanes on Forbes Avenue after a three-hour public meeting on Tuesday night.",
  },
  {
    name: "cookie banner",
    text: "We use cookies to improve your experience. By continuing to browse this site, you agree to our cookie policy.",
  },
  {
    name: "sourdough",
    text: "To bake sourdough at home, feed your starter the night before, mix, fold every half hour, proof overnight, and bake in a very hot dutch oven.",
  },
  {
    name: "bike lanes, repost",
    text: "City council approves new protected bike lanes on Forbes Avenue after a long public meeting on Tuesday night, officials said.",
  },
  {
    name: "cookie banner, v2",
    text: "We use cookies to improve your experience. By continuing to browse this site you agree to our use of cookies.",
  },
  {
    name: "bike lanes, rewrite",
    text: "Officials said the city council approved protected bike lanes on Forbes Avenue after a long public meeting on Tuesday.",
  },
  {
    name: "weather",
    text: "Pittsburgh weather this weekend: sunny on Saturday, light rain on Sunday, and highs near sixty degrees.",
  },
  {
    name: "bike lanes, summary",
    text: "Protected bike lanes are coming to Forbes Avenue, officials said, after a long public meeting on Tuesday.",
  },
];
const N_DOCS = DOCS.length;

const PRESETS = [
  { b: 16, r: 4 },
  { b: 32, r: 2 },
  { b: 8, r: 8 },
  { b: 4, r: 64, note: "HW run" },
];

const STAGES = ["Shingle", "MinHash", "LSH bands", "Components"] as const;

const CAPTIONS = [
  `Each document becomes the set of its overlapping ${K}-character shingles. Jaccard similarity is the shared shingles over all distinct shingles. Edit either document and watch every later stage follow.`,
  "For each of N seeded hash functions, the signature keeps the smallest hash over the document's shingles. Two signatures agree at a position with probability equal to their Jaccard similarity, so the match rate estimates it without ever comparing shingle sets.",
  "Split the signature into b bands of r rows. Documents that agree on every row of any one band share a bucket and become candidates. The S-curve 1 − (1 − sʳ)ᵇ is the chance of that, and it turns steep near (1/b)^(1/r).",
  "Each bucket becomes a star of edges from its smallest id. Min-label propagation then spreads the smallest id one hop per round until nothing changes, and one seeded random document per component survives.",
];

const docHue = (d: number) => (d * 47 + 250) % 360;
const docColor = (d: number) => `hsl(${docHue(d)} 72% 60%)`;
// min hashes are always small numbers, so scramble the value before picking a hue
const valueColor = (v: number) =>
  `hsl(${(Math.imul(v, 0x9e3779b1) >>> 0) % 360} 68% 58%)`;
const showWs = (s: string) => s.replace(/ /g, "·");

// graph layout (viewBox 560 x 280)
// related docs sit near each other: the bike-lane rewrites on the left, the
// cookie banners on the right, the two loners in between
const NODE_POS: { x: number; y: number; label: "above" | "below" | "right" }[] =
  [
    { x: 110, y: 70, label: "above" }, // d0 bike lanes
    { x: 430, y: 60, label: "above" }, // d1 cookie banner
    { x: 470, y: 228, label: "below" }, // d2 sourdough
    { x: 210, y: 145, label: "right" }, // d3 bike lanes, repost
    { x: 470, y: 140, label: "below" }, // d4 cookie banner, v2
    { x: 110, y: 215, label: "below" }, // d5 bike lanes, rewrite
    { x: 300, y: 60, label: "above" }, // d6 weather
    { x: 330, y: 215, label: "below" }, // d7 bike lanes, summary
  ];
const NODE_R = 22;

const btn =
  "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors";

export function MinHashDedupViz() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-80px" });

  const [texts, setTexts] = useState(() => DOCS.map((d) => d.text));
  const [pair, setPair] = useState<[number, number]>([0, 3]);
  const [presetIdx, setPresetIdx] = useState(0);
  const [stage, setStage] = useState(0);
  const { b: bands, r: rows } = PRESETS[presetIdx];
  const n = bands * rows;

  const shingles = useMemo(() => texts.map((t) => shingle(t, K)), [texts]);
  const keys = useMemo(() => hashKeys(n), [n]);
  const sigs = useMemo(
    () => shingles.map((s) => signature(s, keys)),
    [shingles, keys],
  );
  const graph = useMemo(() => {
    const edges = starEdges(buckets(sigs, bands, rows));
    const history = propagate(N_DOCS, edges);
    const inGraph = new Set(edges.flat());
    const keep = survivors(history[history.length - 1], inGraph);
    return { edges, history, inGraph, keep };
  }, [sigs, bands, rows]);
  const pairs = useMemo(() => {
    const out: { a: number; b: number; j: number; cand: boolean }[] = [];
    for (let a = 0; a < N_DOCS; a++)
      for (let b = a + 1; b < N_DOCS; b++)
        out.push({
          a,
          b,
          j: jaccard(shingles[a], shingles[b]).j,
          cand: matchingBands(sigs[a], sigs[b], bands, rows).some(Boolean),
        });
    return out;
  }, [shingles, sigs, bands, rows]);

  const [a, b] = pair;
  const exact = jaccard(shingles[a], shingles[b]);
  const sigA = sigs[a];
  const sigB = sigs[b];
  let matches = 0;
  for (let i = 0; i < n; i++) if (sigA[i] === sigB[i]) matches++;
  const bandHits = matchingBands(sigA, sigB, bands, rows);
  const threshold = Math.pow(1 / bands, 1 / rows);
  const edited = texts.some((t, i) => t !== DOCS[i].text);

  // ---- stage 4 playback: rounds 0..last, then last+1 shows survivors ----
  const last = graph.history.length - 1;
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(false);
  const graphKey = JSON.stringify(graph.edges);
  // replay from round 0 on entering the stage or whenever the graph changes
  useEffect(() => {
    if (stage !== 3) return;
    setPhase(reduced ? last + 1 : 0);
    setPlaying(!reduced);
    // `last` follows graphKey
  }, [stage, reduced, graphKey]);
  useEffect(() => {
    if (!playing || !inView || stage !== 3) return;
    if (phase > last) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setPhase((p) => p + 1), 1100);
    return () => clearTimeout(t);
  }, [playing, inView, stage, phase, last]);

  const labels = graph.history[Math.min(phase, last)];
  const prev = graph.history[Math.max(0, Math.min(phase, last) - 1)];
  const changed =
    phase === 0 ? 0 : labels.filter((l, i) => l !== prev[i]).length;
  const showKeep = phase > last;
  const kept = graph.keep.filter(Boolean).length;

  const setText = (d: number, t: string) =>
    setTexts((ts) => ts.map((x, i) => (i === d ? t : x)));

  const docSelect = (slot: 0 | 1) => (
    <select
      value={pair[slot]}
      onChange={(e) => {
        const d = Number(e.target.value);
        setPair((p) => {
          const next: [number, number] = [p[0], p[1]];
          next[slot] = d;
          if (next[0] === next[1]) next[1 - slot] = p[slot];
          return next;
        });
      }}
      aria-label={`Document ${slot ? "B" : "A"}`}
      className="min-w-0 rounded-md border hairline bg-bg px-2 py-1 font-mono text-xs font-semibold text-fg"
    >
      {DOCS.map((d, i) => (
        <option key={i} value={i}>
          d{i} · {d.name}
        </option>
      ))}
    </select>
  );

  return (
    <div ref={ref} className="card overflow-hidden">
      {/* ---------- header: stages + band config ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline px-4 py-3.5 sm:px-5">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Pipeline stage"
        >
          {STAGES.map((s, i) => (
            <button
              key={s}
              role="tab"
              aria-selected={stage === i}
              onClick={() => setStage(i)}
              className={btn}
              style={{
                color: stage === i ? "rgb(var(--bg))" : ML(),
                background: stage === i ? ML() : "transparent",
                borderColor: ML(stage === i ? 1 : 0.45),
              }}
            >
              <span className="opacity-70">{i + 1}</span> {s}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 font-mono text-xs text-muted">
          bands × rows
          <select
            value={presetIdx}
            onChange={(e) => setPresetIdx(Number(e.target.value))}
            className="rounded-md border hairline bg-bg px-2 py-1 font-semibold text-fg"
          >
            {PRESETS.map((p, i) => (
              <option key={i} value={i}>
                {p.b} × {p.r}
                {p.note ? ` (${p.note})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* ---------- pair picker (stages 1-3) ---------- */}
      {stage < 3 && (
        <div className="flex flex-wrap items-center gap-2 border-b hairline px-4 py-2.5 font-mono text-xs text-muted sm:px-5">
          compare {docSelect(0)} with {docSelect(1)}
          {edited && (
            <button
              onClick={() => setTexts(DOCS.map((d) => d.text))}
              className="ml-auto flex items-center gap-1 underline decoration-dotted underline-offset-4 hover:text-fg"
            >
              <RotateCcw size={12} /> restore texts
            </button>
          )}
        </div>
      )}

      <div className="px-4 py-5 sm:px-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={stage}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
          >
            {stage === 0 && (
              <ShingleStage
                texts={texts}
                a={a}
                b={b}
                setText={setText}
                exact={exact}
                sizes={[shingles[a].size, shingles[b].size]}
                inB={shingles[b]}
              />
            )}
            {stage === 1 && (
              <MinHashStage
                sigA={sigA}
                sigB={sigB}
                n={n}
                matches={matches}
                j={exact.j}
                reduced={!!reduced}
              />
            )}
            {stage === 2 && (
              <LshStage
                sigA={sigA}
                sigB={sigB}
                bands={bands}
                rows={rows}
                bandHits={bandHits}
                threshold={threshold}
                pairs={pairs}
                selected={[a, b]}
                onPick={(x, y) => setPair([x, y])}
              />
            )}
            {stage === 3 && (
              <GraphStage
                edges={graph.edges}
                labels={labels}
                inGraph={graph.inGraph}
                keep={graph.keep}
                showKeep={showKeep}
                prev={prev}
                phase={phase}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {stage === 3 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (phase > last) setPhase(0);
                setPlaying((p) => !p);
              }}
              className={btn}
              style={{ color: ML(), borderColor: ML(0.5) }}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? "Pause" : phase > last ? "Replay" : "Play"}
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                setPhase((p) => Math.min(p + 1, last + 1));
              }}
              disabled={phase > last}
              className={`${btn} disabled:opacity-40`}
              style={{ color: "rgb(var(--fg))", borderColor: LINE() }}
            >
              Step <ChevronRight size={13} />
            </button>
            <p className="font-mono text-xs text-muted" aria-live="polite">
              {showKeep ? (
                <>
                  <span className="font-semibold text-fg">
                    Kept {kept} of {N_DOCS}
                  </span>
                  : one seeded random doc per component, plus every doc that
                  matched nothing.
                </>
              ) : phase === 0 ? (
                <>
                  <span className="font-semibold text-fg">Round 0</span>: every
                  doc is labeled with its own id.
                </>
              ) : (
                <>
                  <span className="font-semibold text-fg">Round {phase}</span>:{" "}
                  {changed
                    ? `${changed} label${changed > 1 ? "s" : ""} changed.`
                    : "nothing changed, so the labels have converged."}
                </>
              )}
            </p>
          </div>
        )}

        <p className="mt-5 max-w-[60rem] text-sm leading-relaxed text-muted">
          {CAPTIONS[stage]}
        </p>
      </div>

      {/* ---------- footer: navigation + the real run ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t hairline px-4 py-3 sm:px-5">
        <p className="font-mono text-[11px] leading-relaxed text-muted">
          Full run on Polars Cloud:{" "}
          <span className="font-semibold text-fg">4,998,441</span> Common Crawl
          docs (10.9 GiB) →{" "}
          <span className="font-semibold text-fg">4,224,499</span> kept · 9-char
          shingles · 4 × 64 bands · 16 nodes · 19 label rounds
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setStage((s) => Math.max(0, s - 1))}
            disabled={stage === 0}
            className={`${btn} disabled:opacity-40`}
            style={{ color: "rgb(var(--fg))", borderColor: LINE() }}
          >
            <ChevronLeft size={13} /> Back
          </button>
          <button
            onClick={() => setStage((s) => Math.min(STAGES.length - 1, s + 1))}
            disabled={stage === STAGES.length - 1}
            className={`${btn} disabled:opacity-40`}
            style={{ color: ML(), borderColor: ML(0.5) }}
          >
            Next <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================= stage 1: shingles + Jaccard ================= */

function ShingleStage({
  texts,
  a,
  b,
  setText,
  exact,
  sizes,
  inB,
}: {
  texts: string[];
  a: number;
  b: number;
  setText: (d: number, t: string) => void;
  exact: { inter: number; union: number; j: number };
  sizes: [number, number];
  inB: Set<string>;
}) {
  const sample = orderedShingles(texts[a], K).slice(0, 28);
  const onlyA = sizes[0] - exact.inter;
  const onlyB = sizes[1] - exact.inter;
  const pct = (x: number) => `${exact.union ? (x / exact.union) * 100 : 0}%`;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {[a, b].map((d, i) => (
          <label key={i} className="block min-w-0">
            <span className="font-mono text-[11px] text-muted">
              <span className="font-semibold" style={{ color: docColor(d) }}>
                {i ? "B" : "A"} · d{d}
              </span>{" "}
              · {i ? sizes[1] : sizes[0]} shingles · editable
            </span>
            <textarea
              value={texts[d]}
              onChange={(e) => setText(d, e.target.value)}
              rows={3}
              spellCheck={false}
              className="mt-1 w-full resize-none rounded-lg border hairline bg-bg/70 px-3 py-2 text-sm leading-relaxed text-fg focus:outline-none focus:ring-2"
              style={{ ["--tw-ring-color" as string]: ML(0.5) }}
            />
          </label>
        ))}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-[11px] text-muted">
            |A ∩ B| / |A ∪ B| = {exact.inter} / {exact.union}
          </p>
          <p
            className="font-mono text-2xl font-black tabular-nums"
            style={{ color: ML() }}
          >
            J = {exact.j.toFixed(2)}
          </p>
        </div>
        <div
          className="mt-2 flex h-4 overflow-hidden rounded-full"
          role="img"
          aria-label={`${onlyA} shingles only in A, ${exact.inter} shared, ${onlyB} only in B`}
        >
          <div
            style={{
              width: pct(onlyA),
              background: docColor(a),
              opacity: 0.45,
              transition: "width .3s",
            }}
          />
          <div
            style={{
              width: pct(exact.inter),
              background: ML(),
              transition: "width .3s",
            }}
          />
          <div
            style={{
              width: pct(onlyB),
              background: docColor(b),
              opacity: 0.45,
              transition: "width .3s",
            }}
          />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-muted">
          <span>only A · {onlyA}</span>
          <span style={{ color: ML() }}>shared · {exact.inter}</span>
          <span>only B · {onlyB}</span>
        </div>
      </div>

      <div>
        <p className="font-mono text-[11px] text-muted">
          A's first shingles, highlighted when B has them too
        </p>
        <ul className="mt-2 flex flex-wrap gap-1">
          {sample.map((s) => {
            const shared = inB.has(s);
            return (
              <li
                key={s}
                className="whitespace-pre rounded px-1.5 py-0.5 font-mono text-[11px]"
                style={{
                  background: shared ? ML(0.18) : "transparent",
                  color: shared ? ML() : "rgb(var(--muted))",
                  border: `1px solid ${shared ? ML(0.45) : LINE(0.18)}`,
                }}
              >
                {showWs(s)}
              </li>
            );
          })}
          <li className="px-1 font-mono text-[11px] text-muted">…</li>
        </ul>
      </div>
    </div>
  );
}

/* ================= stage 2: MinHash signatures ================= */

function MinHashStage({
  sigA,
  sigB,
  n,
  matches,
  j,
  reduced,
}: {
  sigA: Uint32Array;
  sigB: Uint32Array;
  n: number;
  matches: number;
  j: number;
  reduced: boolean;
}) {
  const cols = Math.min(n, 32);
  const est = matches / n;
  const se = Math.sqrt((j * (1 - j)) / n);
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_14rem] md:items-start">
      <div className="min-w-0">
        <p className="font-mono text-[11px] text-muted">
          {n} hash functions · top cell A, bottom cell B · color is the min hash
          value, ringed where they agree
        </p>
        <div
          className="mt-2 grid gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          role="img"
          aria-label={`Signatures agree on ${matches} of ${n} positions`}
        >
          {Array.from({ length: n }, (_, i) => {
            const same = sigA[i] === sigB[i];
            return (
              <motion.div
                key={`${n}-${i}`}
                initial={reduced ? false : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  delay: reduced ? 0 : Math.min(i, 128) * 0.006,
                  duration: 0.2,
                }}
                className="flex flex-col gap-px rounded-[3px] p-px"
                style={{ boxShadow: same ? `0 0 0 1.5px ${ML()}` : "none" }}
              >
                <span
                  className="block aspect-square rounded-[2px]"
                  style={{
                    background: valueColor(sigA[i]),
                    opacity: same ? 1 : 0.55,
                  }}
                />
                <span
                  className="block aspect-square rounded-[2px]"
                  style={{
                    background: valueColor(sigB[i]),
                    opacity: same ? 1 : 0.55,
                  }}
                />
              </motion.div>
            );
          })}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-1">
        <Stat label="positions agreeing" value={`${matches} / ${n}`} />
        <Stat label="MinHash estimate" value={est.toFixed(2)} accent />
        <Stat label="exact Jaccard" value={j.toFixed(2)} />
        <Stat label="expected error ±" value={se.toFixed(2)} />
      </dl>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border hairline px-3 py-2">
      <dt className="font-mono text-[11px] text-muted">{label}</dt>
      <dd
        className="font-mono text-lg font-black tabular-nums"
        style={{ color: accent ? ML() : "rgb(var(--fg))" }}
      >
        {value}
      </dd>
    </div>
  );
}

/* ================= stage 3: banding + S-curve ================= */

function LshStage({
  sigA,
  sigB,
  bands,
  rows,
  bandHits,
  threshold,
  pairs,
  selected,
  onPick,
}: {
  sigA: Uint32Array;
  sigB: Uint32Array;
  bands: number;
  rows: number;
  bandHits: boolean[];
  threshold: number;
  pairs: { a: number; b: number; j: number; cand: boolean }[];
  selected: [number, number];
  onPick: (a: number, b: number) => void;
}) {
  const hits = bandHits.filter(Boolean).length;
  const bandCols = Math.min(rows, 16);
  // S-curve geometry (viewBox 300 x 210)
  const X0 = 34;
  const X1 = 290;
  const Y0 = 180;
  const Y1 = 12;
  const sx = (s: number) => X0 + s * (X1 - X0);
  const sy = (p: number) => Y0 - p * (Y0 - Y1);
  const curve = Array.from({ length: 101 }, (_, i) => {
    const s = i / 100;
    return `${i ? "L" : "M"}${sx(s).toFixed(1)},${sy(candidateProb(s, bands, rows)).toFixed(1)}`;
  }).join("");
  const [sa, sb] = [Math.min(...selected), Math.max(...selected)];
  const nCand = pairs.filter((p) => p.cand).length;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="min-w-0">
        <p className="font-mono text-[11px] text-muted">
          {bands} bands × {rows} rows · filled cell = A and B agree ·{" "}
          <span
            className="font-semibold"
            style={{ color: hits ? ML() : undefined }}
          >
            {hits
              ? `${hits} band${hits > 1 ? "s" : ""} match → candidates`
              : "no band matches → not compared"}
          </span>
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {bandHits.map((hit, j) => (
            <div
              key={`${bands}-${j}`}
              className="rounded-md p-1"
              style={{
                border: `1.5px solid ${hit ? ML() : LINE(0.2)}`,
                background: hit ? ML(0.12) : "transparent",
              }}
              title={`band ${j}${hit ? ": all rows match" : ""}`}
            >
              <div
                className="grid gap-[2px]"
                style={{ gridTemplateColumns: `repeat(${bandCols}, 7px)` }}
              >
                {Array.from({ length: rows }, (_, k) => {
                  const i = j * rows + k;
                  const same = sigA[i] === sigB[i];
                  return (
                    <span
                      key={k}
                      className="block h-[7px] w-[7px] rounded-[1.5px]"
                      style={{
                        background: same ? ML(hit ? 1 : 0.7) : LINE(0.14),
                      }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        <p className="font-mono text-[11px] text-muted">
          all {pairs.length} pairs · filled = actually bucketed ({nCand}) ·
          click a dot to compare it
        </p>
        <svg
          viewBox="0 0 300 210"
          className="mt-2 w-full max-w-[420px]"
          role="img"
          aria-label={`Candidate probability S-curve for ${bands} bands of ${rows} rows, threshold about ${threshold.toFixed(2)}`}
        >
          <line x1={X0} y1={Y0} x2={X1} y2={Y0} stroke={LINE(0.35)} />
          <line x1={X0} y1={Y0} x2={X0} y2={Y1} stroke={LINE(0.35)} />
          {[0, 0.5, 1].map((t) => (
            <g
              key={t}
              className="font-mono"
              fontSize={9}
              fill="rgb(var(--muted))"
            >
              <text x={sx(t)} y={Y0 + 13} textAnchor="middle">
                {t}
              </text>
              <text x={X0 - 6} y={sy(t) + 3} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          <text
            x={(X0 + X1) / 2}
            y={208}
            textAnchor="middle"
            className="font-mono"
            fontSize={9}
            fill="rgb(var(--muted))"
          >
            exact Jaccard s
          </text>
          <line
            x1={sx(threshold)}
            y1={Y0}
            x2={sx(threshold)}
            y2={Y1}
            stroke={ML(0.5)}
            strokeDasharray="3 3"
          />
          <text
            x={sx(threshold) + (threshold > 0.8 ? -4 : 4)}
            y={Y0 - 10}
            textAnchor={threshold > 0.8 ? "end" : "start"}
            className="font-mono"
            fontSize={9}
            fill={ML()}
          >
            t ≈ {threshold.toFixed(2)}
          </text>
          <path d={curve} fill="none" stroke={ML()} strokeWidth={2} />
          {pairs.map((p) => {
            const sel = p.a === sa && p.b === sb;
            return (
              <circle
                key={`${p.a}-${p.b}`}
                cx={sx(p.j)}
                cy={sy(candidateProb(p.j, bands, rows))}
                r={sel ? 6 : 4}
                fill={p.cand ? ML() : "rgb(var(--bg))"}
                stroke={sel ? "rgb(var(--fg))" : ML()}
                strokeWidth={sel ? 2 : 1.3}
                className="cursor-pointer"
                onClick={() => onPick(p.a, p.b)}
              >
                <title>
                  d{p.a} · d{p.b}: J = {p.j.toFixed(2)}
                  {p.cand ? ", bucketed together" : ""}
                </title>
              </circle>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ================= stage 4: graph + label propagation ================= */

function GraphStage({
  edges,
  labels,
  prev,
  inGraph,
  keep,
  showKeep,
  phase,
}: {
  edges: [number, number][];
  labels: number[];
  prev: number[];
  inGraph: Set<number>;
  keep: boolean[];
  showKeep: boolean;
  phase: number;
}) {
  return (
    <div>
      <svg
        viewBox="0 0 560 280"
        className="mx-auto w-full max-w-[760px]"
        role="img"
        aria-label={`Graph of ${N_DOCS} documents with ${edges.length} LSH edges; node color shows each document's component label`}
      >
        {edges.map(([x, y]) => (
          <line
            key={`${x}-${y}`}
            x1={NODE_POS[x].x}
            y1={NODE_POS[x].y}
            x2={NODE_POS[y].x}
            y2={NODE_POS[y].y}
            stroke={labels[x] === labels[y] ? docColor(labels[x]) : LINE(0.35)}
            strokeWidth={2}
            style={{ transition: "stroke .4s" }}
          />
        ))}
        {DOCS.map((doc, d) => {
          const { x, y, label: side } = NODE_POS[d];
          const l = labels[d];
          const gone = showKeep && !keep[d];
          const flipped = phase > 0 && !showKeep && l !== prev[d];
          return (
            <g key={d}>
              {/* opaque backing so edges never show through a faded node */}
              <circle cx={x} cy={y} r={NODE_R} fill="rgb(var(--tile))" />
              <g style={{ opacity: gone ? 0.3 : 1, transition: "opacity .4s" }}>
                {flipped && (
                  <motion.circle
                    cx={x}
                    cy={y}
                    fill="none"
                    stroke={docColor(l)}
                    strokeWidth={2}
                    initial={{ r: NODE_R, opacity: 0.9 }}
                    animate={{ r: NODE_R + 14, opacity: 0 }}
                    transition={{ duration: 0.8 }}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={NODE_R}
                  fill={inGraph.has(d) ? docColor(l) : "rgb(var(--tile))"}
                  stroke={
                    showKeep && keep[d]
                      ? "rgb(var(--fg))"
                      : inGraph.has(d)
                        ? "none"
                        : LINE(0.4)
                  }
                  strokeWidth={2.5}
                  strokeDasharray={inGraph.has(d) ? undefined : "3 3"}
                  style={{ transition: "fill .4s" }}
                />
                <text
                  x={x}
                  y={y + 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="font-mono"
                  fontSize={14}
                  fontWeight={800}
                  fill={inGraph.has(d) ? "#111" : "rgb(var(--fg))"}
                >
                  d{d}
                </text>
                <text
                  x={side === "right" ? x + NODE_R + 8 : x}
                  y={
                    side === "right"
                      ? y + 4
                      : side === "below"
                        ? y + NODE_R + 17
                        : y - NODE_R - 9
                  }
                  textAnchor={side === "right" ? "start" : "middle"}
                  className="font-mono"
                  fontSize={13}
                  fill="rgb(var(--muted))"
                >
                  {doc.name}
                  {inGraph.has(d) && !showKeep ? `  → d${l}` : ""}
                  {gone ? "  ✕" : ""}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
