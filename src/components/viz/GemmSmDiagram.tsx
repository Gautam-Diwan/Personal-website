import { K_TILES, type SimResult, type Variant } from "./gemmPipeline";
import { GLOSSARY } from "./gemmGlossary";

/*
 * One SM at time t: packets of A/B tiles travel HBM -> TMA -> SMEM stages,
 * the tensor core reads a stage and accumulates into TMEM, and the writeback
 * warpgroup drains TMEM and stores D back to HBM. Everything is derived from
 * the same simulation the timeline draws, so the two always agree.
 *
 * Text is kept to a name and one short state per unit; definitions show as a
 * tooltip beside the unit only while it is hovered (or tapped).
 */

const C = {
  load: (a = 1) => `rgb(var(--web) / ${a})`,
  mma: (a = 1) => `rgb(var(--systems) / ${a})`,
  epi: (a = 1) => `rgb(var(--ml) / ${a})`,
  stall: (a = 1) => `rgb(var(--ai) / ${a})`,
  line: (a = 0.3) => `rgb(var(--line) / ${a})`,
};
const FG = "rgb(var(--fg))";
const MUTED = "rgb(var(--muted))";

type Rect = { x: number; y: number; w: number; h: number };
type Pt = [number, number];
type Layout = {
  w: number;
  h: number;
  gmem: Rect;
  tma: Rect;
  smem: Rect;
  tc: Rect;
  peer: Rect;
  tmem: Rect;
  epi: Rect;
  /** slots stacked vertically (wide) or side by side (narrow) */
  stack: "v" | "h";
  storePath: Pt[];
  title: number;
  sub: number;
};

const WIDE: Layout = {
  w: 820,
  h: 244,
  gmem: { x: 8, y: 8, w: 120, h: 208 },
  tma: { x: 158, y: 80, w: 96, h: 60 },
  smem: { x: 284, y: 8, w: 168, h: 208 },
  tc: { x: 484, y: 8, w: 150, h: 136 },
  peer: { x: 484, y: 160, w: 150, h: 56 },
  tmem: { x: 662, y: 8, w: 150, h: 100 },
  epi: { x: 662, y: 124, w: 150, h: 92 },
  stack: "v",
  storePath: [
    [737, 216],
    [737, 236],
    [68, 236],
    [68, 216],
  ],
  title: 12,
  sub: 10.5,
};

const NARROW: Layout = {
  w: 360,
  h: 590,
  gmem: { x: 12, y: 8, w: 336, h: 74 },
  tma: { x: 128, y: 108, w: 104, h: 50 },
  smem: { x: 12, y: 184, w: 336, h: 132 },
  tc: { x: 12, y: 346, w: 200, h: 96 },
  peer: { x: 226, y: 352, w: 122, h: 70 },
  tmem: { x: 12, y: 466, w: 162, h: 108 },
  epi: { x: 186, y: 466, w: 162, h: 108 },
  stack: "h",
  storePath: [
    [348, 520],
    [354, 520],
    [354, 45],
    [348, 45],
  ],
  title: 13.5,
  sub: 12,
};

/** glossary ids that light up each diagram unit */
const ALIASES: Record<string, string[]> = {
  "tensor-core": ["tensor-core", "mma", "tcgen05", "warp", "warp-spec"],
  tma: ["tma", "warp", "warp-spec"],
  epilogue: ["epilogue", "registers", "warpgroup", "warp-spec"],
  gmem: ["gmem", "gemm"],
  smem: ["smem", "stage", "mbarrier"],
};
const hits = (id: string, focus: string | null) =>
  !!focus && (ALIASES[id] ?? [id]).includes(focus);

const mid = (r: Rect): Pt => [r.x + r.w / 2, r.y + r.h / 2];
const right = (r: Rect): Pt => [r.x + r.w, r.y + r.h / 2];
const left = (r: Rect): Pt => [r.x, r.y + r.h / 2];
const top = (r: Rect): Pt => [r.x + r.w / 2, r.y];
const bottom = (r: Rect): Pt => [r.x + r.w / 2, r.y + r.h];

function along(pts: Pt[], f: number): Pt {
  const lens = pts
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = Math.max(0, Math.min(1, f)) * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const u = lens[i] ? d / lens[i] : 0;
      return [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u,
      ];
    }
    d -= lens[i];
  }
  return pts[pts.length - 1];
}

const poly = (pts: Pt[]) => pts.map((p) => p.join(",")).join(" ");
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** why the tensor core is idle at t, in a few words */
function idleReason(v: Variant, sim: SimResult, t: number): string {
  const next = sim.mma.find((x) => x.start > t);
  if (!next) return "";
  const row = sim.stages.flat().find((r) => near(r.read.start, next.start));
  const prev =
    next.tile > 0 ? sim.epi.find((e) => e.tile === next.tile - 1) : undefined;
  if (!row) return "";
  if (next.k === 0 && prev && prev.end >= row.load.end && prev.end > t)
    return "waiting on TMEM";
  if (!v.warpSpec && prev && near(row.load.start, prev.end))
    return "blocked by writeback";
  return "waiting on data";
}

export function GemmSmDiagram({
  v,
  sim,
  t,
  narrow,
  focus,
  onHover,
  onPin,
}: {
  v: Variant;
  sim: SimResult;
  t: number;
  narrow: boolean;
  /** glossary id being looked at (hovered or pinned) */
  focus: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
}) {
  const L = narrow ? NARROW : WIDE;
  const D = v.depth;
  const consumers = v.mma.length;
  const peerOn = v.id === "cluster" || v.id === "final";

  // ---- state at time t ----
  const slotRects: Rect[] = Array.from({ length: D }, (_, s) => {
    const pad = 8;
    const head = L.stack === "v" ? 40 : 20;
    if (L.stack === "v") {
      const h = (L.smem.h - head - pad - (D - 1) * 6) / D;
      return {
        x: L.smem.x + pad,
        y: L.smem.y + head + s * (h + 6),
        w: L.smem.w - pad * 2,
        h,
      };
    }
    const w = (L.smem.w - pad * 2 - (D - 1) * 6) / D;
    return {
      x: L.smem.x + pad + s * (w + 6),
      y: L.smem.y + head + 4,
      w,
      h: L.smem.h - head - pad - 4,
    };
  });
  const slotIn = (r: Rect) => (L.stack === "v" ? left(r) : top(r));
  const slotOut = (r: Rect) => (L.stack === "v" ? right(r) : bottom(r));

  const slots = sim.stages.map((rows) =>
    rows.find((r) => r.load.start <= t && t < r.read.end),
  );
  const mma = sim.mma.find((m) => m.start <= t && t < m.end);
  const epi = sim.epi.find((e) => e.start <= t && t < e.end);
  const stored = sim.epi.filter((e) => e.end <= t).length;
  const loadsInFlight = slots.filter(
    (r) => r && r.load.start <= t && t < r.load.end,
  ).length;
  const reason = mma ? "" : idleReason(v, sim, t);

  // accumulator fill per consumer (TMEM half)
  const started = sim.mma.filter((m) => m.start <= t);
  const last = started[started.length - 1];
  const fills = Array.from({ length: consumers }, (_, c) => {
    if (epi) return 1 - (t - epi.start) / (epi.end - epi.start);
    if (!last) return 0;
    const tileEpi = sim.epi.find((e) => e.tile === last.tile);
    if (tileEpi && tileEpi.end <= t) return 0;
    const segs = sim.mma.filter(
      (m) => m.tile === last.tile && m.consumer === c,
    );
    const done = segs.reduce(
      (a, m) => a + Math.max(0, Math.min(t, m.end) - m.start),
      0,
    );
    return Math.min(1, done / (K_TILES * v.mma[c]));
  });
  const mmaSlot = mma
    ? sim.stages.findIndex((rows) =>
        rows.some((r) => r.read.start <= t && t < r.read.end),
      )
    : -1;

  // ---- drawing helpers ----
  const unit = (
    id: string,
    r: Rect,
    title: string,
    sub: string,
    active: boolean,
    color: string,
    opts: { dashed?: boolean; dim?: boolean; subColor?: string } = {},
  ) => {
    const hot = hits(id, focus);
    return (
      <g
        className="cursor-help"
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(null)}
        onClick={() => onPin(id)}
        style={{ opacity: opts.dim ? 0.35 : 1, transition: "opacity .3s" }}
      >
        <rect
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          rx={10}
          fill={active ? color.replace(/[\d.]+\)$/, "0.1)") : C.line(0.04)}
          stroke={hot ? FG : active ? color : C.line(0.25)}
          strokeWidth={hot ? 2.2 : active ? 1.8 : 1}
          strokeDasharray={opts.dashed ? "5 4" : undefined}
          style={{ transition: "stroke .2s, fill .2s" }}
        />
        <text
          x={r.x + 10}
          y={r.y + 19}
          className="font-mono"
          fontSize={L.title}
          fontWeight={700}
          fill={FG}
        >
          {title}
        </text>
        {sub && (
          <text
            x={r.x + 10}
            y={r.y + 34}
            className="font-mono"
            fontSize={L.sub}
            fontWeight={opts.subColor ? 700 : 400}
            fill={opts.subColor ?? MUTED}
          >
            {sub}
          </text>
        )}
      </g>
    );
  };

  const loadPath = (s: number): Pt[] =>
    L.stack === "v"
      ? [
          [L.gmem.x + L.gmem.w, L.tma.y + L.tma.h - 12],
          [L.tma.x, L.tma.y + L.tma.h - 12],
          [L.tma.x + L.tma.w, L.tma.y + L.tma.h - 12],
          slotIn(slotRects[s]),
        ]
      : [
          [L.tma.x + L.tma.w - 14, L.gmem.y + L.gmem.h],
          [L.tma.x + L.tma.w - 14, L.tma.y],
          [L.tma.x + L.tma.w - 14, L.tma.y + L.tma.h],
          slotIn(slotRects[s]),
        ];

  const tmemOut: Pt = L.stack === "v" ? bottom(L.tmem) : right(L.tmem);
  const epiIn: Pt = L.stack === "v" ? top(L.epi) : left(L.epi);
  const tcToTmem: Pt[] =
    L.stack === "v"
      ? [
          right(L.tc),
          [L.tmem.x - 14, right(L.tc)[1]],
          [L.tmem.x - 14, mid(L.tmem)[1]],
          left(L.tmem),
        ]
      : [
          bottom(L.tc),
          [bottom(L.tc)[0], L.tmem.y - 12],
          [top(L.tmem)[0], L.tmem.y - 12],
          top(L.tmem),
        ];
  const tcIn: Pt = L.stack === "v" ? left(L.tc) : top(L.tc);
  const peerOut: Pt = L.stack === "v" ? top(L.peer) : left(L.peer);
  const peerIn: Pt = L.stack === "v" ? bottom(L.tc) : right(L.tc);

  // ---- tooltip anchored to the focused unit ----
  const g = focus ? GLOSSARY.find((x) => x.id === focus) : undefined;
  const anchor: Rect | undefined = g
    ? (
        {
          gmem: L.gmem,
          gemm: L.gmem,
          tma: L.tma,
          smem: L.smem,
          stage: L.smem,
          mbarrier: L.smem,
          "tensor-core": L.tc,
          mma: L.tc,
          tcgen05: L.tc,
          warp: L.tc,
          "warp-spec": L.tc,
          cluster: L.peer,
          tmem: L.tmem,
          epilogue: L.epi,
          registers: L.epi,
          warpgroup: L.epi,
        } as Record<string, Rect>
      )[g.id]
    : undefined;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${L.w} ${L.h}`}
        className="block w-full"
        role="img"
        aria-label={`One SM at time ${t.toFixed(0)}: ${loadsInFlight} loads in flight, tensor core ${mma ? "computing" : `idle, ${reason}`}, writeback ${epi ? "active" : "idle"}, ${stored} output tiles stored`}
      >
        <defs>
          <pattern
            id="gemm-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill={C.load(0.2)} />
            <rect width="3" height="6" fill={C.load(0.7)} />
          </pattern>
        </defs>

        {g && !anchor && (
          <rect
            x={2}
            y={2}
            width={L.w - 4}
            height={L.h - 4}
            rx={14}
            fill="none"
            stroke={FG}
            strokeWidth={1.5}
            strokeDasharray="6 5"
          />
        )}

        {/* static wiring */}
        {Array.from({ length: D }, (_, s) => (
          <polyline
            key={`w${s}`}
            points={poly(loadPath(s))}
            fill="none"
            stroke={C.line(0.12)}
            strokeWidth={1.2}
          />
        ))}
        <polyline
          points={poly(tcToTmem)}
          fill="none"
          stroke={mma ? C.mma(0.8) : C.line(0.15)}
          strokeWidth={mma ? 2.4 : 1.2}
          strokeDasharray={mma ? "6 4" : undefined}
          className={mma ? "gemm-flow" : undefined}
        />
        <polyline
          points={poly([tmemOut, epiIn])}
          fill="none"
          stroke={epi ? C.epi(0.8) : C.line(0.15)}
          strokeWidth={epi ? 2.4 : 1.2}
          strokeDasharray={epi ? "6 4" : undefined}
          className={epi ? "gemm-flow" : undefined}
        />
        <polyline
          points={poly(L.storePath)}
          fill="none"
          stroke={C.line(0.12)}
          strokeWidth={1.2}
          strokeDasharray="3 4"
        />
        {peerOn && (
          <polyline
            points={poly([peerOut, peerIn])}
            fill="none"
            stroke={mma ? C.mma(0.7) : C.line(0.15)}
            strokeWidth={mma ? 2 : 1.2}
            strokeDasharray="5 4"
            className={mma ? "gemm-flow" : undefined}
          />
        )}
        {mmaSlot >= 0 && (
          <polyline
            points={poly([slotOut(slotRects[mmaSlot]), tcIn])}
            fill="none"
            stroke={C.mma(0.85)}
            strokeWidth={2.4}
            strokeDasharray="6 4"
            className="gemm-flow"
          />
        )}

        {/* global memory */}
        {unit(
          "gmem",
          L.gmem,
          "Global memory",
          narrow ? "" : "HBM",
          false,
          C.line(),
        )}
        {(() => {
          const r = L.gmem;
          const vert = L.stack === "v";
          const size = vert ? 40 : 34;
          const y0 = vert ? r.y + 46 : r.y + 36;
          const items: [string, number, number, string][] = vert
            ? [
                ["A", r.x + 14, y0, C.load(0.5)],
                ["B", r.x + 14 + size + 12, y0, C.load(0.5)],
                ["D", r.x + 14, y0 + size + 14, C.epi(0.5)],
              ]
            : [
                ["A", r.x + 14, y0, C.load(0.5)],
                ["B", r.x + 14 + size + 10, y0, C.load(0.5)],
                ["D", r.x + 14 + (size + 10) * 2, y0, C.epi(0.5)],
              ];
          return items.map(([name, x, y, color]) => (
            <g key={name} pointerEvents="none">
              <rect
                x={x}
                y={y}
                width={name === "D" ? (vert ? size * 2 + 12 : size + 34) : size}
                height={size}
                rx={4}
                fill={color}
              />
              <text
                x={x + 6}
                y={y + 15}
                className="font-mono"
                fontSize={L.sub}
                fontWeight={800}
                fill={FG}
              >
                {name}
              </text>
              {name === "D" && (
                <text
                  x={x + 6}
                  y={y + size - 7}
                  className="font-mono"
                  fontSize={L.sub - 0.5}
                  fill={FG}
                >
                  {stored} tile{stored === 1 ? "" : "s"}
                </text>
              )}
            </g>
          ));
        })()}

        {/* TMA */}
        {unit(
          "tma",
          L.tma,
          v.syncLoad ? "Threads" : "TMA",
          v.syncLoad
            ? "copy by hand"
            : loadsInFlight
              ? `${loadsInFlight} in flight`
              : "idle",
          loadsInFlight > 0,
          C.load(),
        )}

        {/* SMEM stages */}
        {unit(
          "smem",
          L.smem,
          "Shared memory",
          narrow ? "" : `${D} stage${D > 1 ? "s" : ""}`,
          false,
          C.line(),
        )}
        {narrow && (
          <text
            x={L.smem.x + L.smem.w - 10}
            y={L.smem.y + 19}
            textAnchor="end"
            className="font-mono"
            fontSize={L.sub}
            fill={MUTED}
            pointerEvents="none"
          >
            {D} stage{D > 1 ? "s" : ""}
          </text>
        )}
        {slotRects.map((r, s) => {
          const rec = slots[s];
          const loading = rec && t < rec.load.end;
          const reading = rec && t >= rec.read.start;
          const progress =
            rec && loading
              ? (t - rec.load.start) / (rec.load.end - rec.load.start)
              : 1;
          return (
            <g key={s} pointerEvents="none">
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={6}
                fill={C.line(0.05)}
                stroke={reading ? C.mma(0.9) : C.line(0.2)}
                strokeWidth={reading ? 2 : 1}
              />
              {rec && (
                <rect
                  x={r.x}
                  y={r.y}
                  width={L.stack === "v" ? r.w * progress : r.w}
                  height={L.stack === "v" ? r.h : r.h * progress}
                  rx={6}
                  fill={
                    loading
                      ? "url(#gemm-hatch)"
                      : reading
                        ? C.load(0.85)
                        : C.load(0.4)
                  }
                />
              )}
              {/* this stage's "full" mbarrier: lights once every byte has landed */}
              <circle
                cx={r.x + r.w - 8}
                cy={r.y + 8}
                r={focus === "mbarrier" ? 4.5 : 3}
                fill={rec && !loading ? C.mma() : C.line(0.25)}
                stroke={focus === "mbarrier" ? FG : "none"}
                strokeWidth={1.5}
              />
              {rec && (
                <text
                  x={L.stack === "v" ? r.x + 10 : r.x + r.w / 2}
                  y={L.stack === "v" ? r.y + r.h / 2 + 4 : r.y + r.h / 2 + 4}
                  textAnchor={L.stack === "v" ? "start" : "middle"}
                  className="font-mono"
                  fontSize={L.sub}
                  fontWeight={700}
                  fill={FG}
                  stroke="rgb(var(--tile))"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {L.stack === "v"
                    ? `tile ${rec.load.tile} · k${rec.load.k}`
                    : `k${rec.load.k}`}
                </text>
              )}
            </g>
          );
        })}

        {/* tensor core */}
        {unit(
          "tensor-core",
          L.tc,
          "Tensor core",
          mma
            ? consumers > 1
              ? `MMA ${mma.consumer} · k${mma.k}`
              : `computing · k${mma.k}`
            : "idle",
          !!mma,
          C.mma(),
          { subColor: mma ? undefined : C.stall() },
        )}
        {!mma && reason && (
          <text
            x={L.tc.x + 10}
            y={L.tc.y + 50}
            className="font-mono"
            fontSize={L.sub}
            fill={C.stall()}
            pointerEvents="none"
          >
            {reason}
          </text>
        )}
        {mma && (
          <g pointerEvents="none">
            {Array.from({ length: 4 }, (_, i) => (
              <rect
                key={i}
                x={L.tc.x + 12 + i * ((L.tc.w - 24) / 4)}
                y={L.tc.y + L.tc.h - 30}
                width={(L.tc.w - 24) / 4 - 4}
                height={16}
                rx={3}
                fill={C.mma(0.35 + 0.6 * (((t * 3 + i) % 4) / 4))}
              />
            ))}
            <rect
              x={L.tc.x + 12}
              y={L.tc.y + L.tc.h - 9}
              width={(L.tc.w - 24) * ((t - mma.start) / (mma.end - mma.start))}
              height={3}
              rx={1.5}
              fill={C.mma()}
            />
          </g>
        )}
        {peerOn &&
          unit("cluster", L.peer, "Peer CTA", "half of B", !!mma, C.mma(), {
            dashed: true,
          })}

        {/* TMEM */}
        {unit(
          "tmem",
          L.tmem,
          "Tensor memory",
          consumers > 1 ? "2 accumulators" : "accumulator",
          fills.some((f) => f > 0),
          epi ? C.epi() : C.mma(),
        )}
        {fills.map((f, c) => {
          const r = L.tmem;
          const h = (r.h - 50) / consumers - (consumers > 1 ? 3 : 0);
          const y = r.y + 42 + c * (h + 6);
          return (
            <g key={c} pointerEvents="none">
              <rect
                x={r.x + 10}
                y={y}
                width={r.w - 20}
                height={h}
                rx={4}
                fill={C.line(0.06)}
              />
              <rect
                x={r.x + 10}
                y={y}
                width={(r.w - 20) * Math.max(0, f)}
                height={h}
                rx={4}
                fill={epi ? C.epi(0.7) : C.mma(0.7)}
                style={{ transition: "width .08s linear" }}
              />
              <text
                x={r.x + r.w - 16}
                y={y + h / 2 + 4}
                textAnchor="end"
                className="font-mono"
                fontSize={L.sub}
                fontWeight={700}
                fill={FG}
                stroke="rgb(var(--tile))"
                strokeWidth={3}
                paintOrder="stroke"
              >
                {epi ? "draining" : `${Math.round(f * K_TILES)}/${K_TILES}`}
              </text>
            </g>
          );
        })}

        {/* epilogue */}
        {unit(
          "epilogue",
          L.epi,
          "Writeback",
          epi ? `storing tile ${epi.tile}` : "idle",
          !!epi,
          C.epi(),
        )}
        {epi && (
          <rect
            x={L.epi.x + 10}
            y={L.epi.y + L.epi.h - 16}
            width={(L.epi.w - 20) * ((t - epi.start) / (epi.end - epi.start))}
            height={6}
            rx={3}
            fill={C.epi()}
            pointerEvents="none"
          />
        )}

        {/* moving packets: loads */}
        {slots.map((rec, s) => {
          if (!rec || t >= rec.load.end) return null;
          const f = (t - rec.load.start) / (rec.load.end - rec.load.start);
          const [x, y] = along(loadPath(s), f);
          return (
            <g
              key={`p${s}`}
              transform={`translate(${x - 11} ${y - 6})`}
              pointerEvents="none"
            >
              <rect width={10} height={12} rx={2} fill={C.load()} />
              <rect x={12} width={10} height={12} rx={2} fill={C.load(0.65)} />
            </g>
          );
        })}
        {/* moving packet: store */}
        {epi &&
          (() => {
            const f = (t - epi.start) / (epi.end - epi.start);
            const [x, y] =
              f < 0.35
                ? along([tmemOut, epiIn], f / 0.35)
                : along(L.storePath, (f - 0.35) / 0.65);
            return (
              <rect
                x={x - 8}
                y={y - 6}
                width={16}
                height={12}
                rx={2}
                fill={C.epi()}
                pointerEvents="none"
              />
            );
          })()}
      </svg>

      {/* definition tooltip beside the focused unit */}
      {g && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 w-[min(19rem,88%)] rounded-xl border px-3.5 py-2.5 shadow-xl"
          style={{
            background: "rgb(var(--tile))",
            borderColor: "rgb(var(--fg) / 0.35)",
            ...tipPosition(anchor, L, narrow),
          }}
        >
          <p className="font-mono text-xs font-bold text-fg">
            {g.term}
            {g.aka && (
              <span className="ml-1.5 font-normal text-muted">{g.aka}</span>
            )}
          </p>
          <p className="mt-1 text-[13px] leading-snug text-fg/85">{g.def}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Wide: beside the unit (toward the middle of the diagram).
 * Narrow: below the unit if there is room, otherwise above it.
 */
function tipPosition(
  a: Rect | undefined,
  L: Layout,
  narrow: boolean,
): React.CSSProperties {
  if (!a) return { left: "50%", top: "6%", transform: "translateX(-50%)" };
  const pctX = (x: number) => `${(x / L.w) * 100}%`;
  const pctY = (y: number) => `${(y / L.h) * 100}%`;
  if (!narrow) {
    const onLeft = a.x + a.w / 2 < L.w / 2;
    return onLeft
      ? { left: `calc(${pctX(a.x + a.w)} + 10px)`, top: pctY(a.y) }
      : { right: `calc(${pctX(L.w - a.x)} + 10px)`, top: pctY(a.y) };
  }
  const cx = Math.max(22, Math.min(78, ((a.x + a.w / 2) / L.w) * 100));
  return (a.y + a.h) / L.h < 0.6
    ? {
        left: `${cx}%`,
        top: `calc(${pctY(a.y + a.h)} + 8px)`,
        transform: "translateX(-50%)",
      }
    : {
        left: `${cx}%`,
        bottom: `calc(${pctY(L.h - a.y)} + 8px)`,
        transform: "translateX(-50%)",
      };
}
