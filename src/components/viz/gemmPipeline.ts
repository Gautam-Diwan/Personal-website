/*
 * A small discrete-event model of one SM running the CMU 15-642 Blackwell GEMM
 * (TVM TIRX), one variant per optimization step. Times are in abstract units:
 * one 128x128x64 tcgen05 MMA = 1 unit, moving one 32 KiB A+B stage = 1 unit of
 * bandwidth, plus a fixed load latency. It is a model for intuition, not a trace.
 *
 * Rules, per K block i (tile t = i / K_TILES, SMEM stage s = i % depth):
 *  - a load needs its stage free (the MMA that last read it has finished);
 *    without warp specialization the one issuing thread also finishes the
 *    previous tile's epilogue before loading the next tile
 *  - loads overlap in flight but share bandwidth: end = max(start + latency,
 *    previous end + bytes)
 *  - an MMA needs its data, the tensor core, and, at the first K block of a
 *    tile, the accumulator in TMEM drained by the previous tile's epilogue
 *  - the epilogue reads TMEM, casts, and TMA-stores the tile
 */

export type Variant = {
  id: string;
  steps: string;
  label: string;
  depth: number;
  warpSpec: boolean;
  syncLoad: boolean;
  /** tensor-core time per K block, one entry per MMA consumer */
  mma: number[];
  /** bandwidth cost of one stage of loads (32 KiB = 1) */
  bytes: number;
  /** epilogue time per output tile (parallel writeback WGs already folded in) */
  epi: number;
  /** output tile per CTA, for labels */
  tile: string;
  change: string;
  code: string;
};

export const K_TILES = 8;

export const VARIANTS: Variant[] = [
  {
    id: "sync",
    steps: "Steps 1–3",
    label: "Synchronous",
    depth: 1,
    warpSpec: false,
    syncLoad: true,
    mma: [1],
    bytes: 1,
    epi: 3,
    tile: "128×128",
    change:
      "Every thread copies A and B into shared memory, one MMA runs, everyone waits, repeat. The tensor core sits idle through every load.",
    code: "Tx.copy(Asmem, A[m_st:m_st+128, k*64:(k+1)*64])",
  },
  {
    id: "tma",
    steps: "Step 4",
    label: "TMA async",
    depth: 1,
    warpSpec: false,
    syncLoad: false,
    mma: [1],
    bytes: 1,
    epi: 2,
    tile: "128×128",
    change:
      "One elected thread hands the copy to the TMA engine and an mbarrier counts the bytes in. Loads get cheaper, but load and MMA still take turns on a single buffer.",
    code: 'Tx.copy_async(Asmem, A[...], dispatch="tma", mbar=tma_bar)',
  },
  {
    id: "pipe2",
    steps: "Steps 5–6",
    label: "Double buffer",
    depth: 2,
    warpSpec: false,
    syncLoad: false,
    mma: [1],
    bytes: 1,
    epi: 2,
    tile: "128×128",
    change:
      "Two SMEM stages: while the MMA reads stage 0, TMA fills stage 1. A persistent CTA loops over tiles, but the same threads still stop to write each tile back before prefetching the next.",
    code: "Asmem = pool.alloc((PIPE_DEPTH, 128, 64), ...)  # PIPE_DEPTH = 2",
  },
  {
    id: "ws",
    steps: "Step 7",
    label: "Warp-specialized",
    depth: 2,
    warpSpec: true,
    syncLoad: false,
    mma: [1],
    bytes: 1,
    epi: 2,
    tile: "128×128",
    change:
      "A TMA warp, an MMA warp, and a writeback warpgroup run their own loops, chained by four mbarriers. Loads for the next tile now overlap the epilogue, but two stages can't cover the load latency.",
    code: "tma2mma · mma2tma · mma2ld · ld2mma",
  },
  {
    id: "pipe4",
    steps: "Step 8",
    label: "4-stage pipeline",
    depth: 4,
    warpSpec: true,
    syncLoad: false,
    mma: [1],
    bytes: 1,
    epi: 2,
    tile: "128×128",
    change:
      "Four SMEM stages keep four loads in flight instead of two, so twice as much load latency hides behind the math. What idle time is left splits between late loads and the epilogue holding TMEM.",
    code: "PIPE_DEPTH = 4",
  },
  {
    id: "cluster",
    steps: "Step 9",
    label: "2-CTA cluster",
    depth: 4,
    warpSpec: true,
    syncLoad: false,
    mma: [2],
    bytes: 1,
    epi: 4,
    tile: "128×256",
    change:
      "Two CTAs pair up with cta_group=2: the MMA reads B from both CTAs' shared memory, so each CTA computes a 128×256 tile from the same bytes it loaded before. Twice the math per byte.",
    code: "Tx.gemm_async(tmem, Asmem, Bsmem, cta_group=2)  # MMA_N = 256",
  },
  {
    id: "final",
    steps: "Step 10",
    label: "2 MMA consumers",
    depth: 4,
    warpSpec: true,
    syncLoad: false,
    mma: [2, 2],
    bytes: 1.5,
    epi: 4,
    tile: "256×256",
    change:
      "Two MMA warps split a 256-row A block and fill both halves of TMEM, and two writeback warpgroups drain them in parallel. Each stage loads 1.5× the bytes for 2× the math.",
    code: "NUM_CONSUMER = 2  # tmem[:, warp_id*256 : warp_id*256 + 256]",
  },
];

export type Seg = {
  start: number;
  end: number;
  tile: number;
  k: number;
  consumer?: number;
};

export type SimResult = {
  /** per SMEM stage: load in flight, then data resident until its MMA ends */
  stages: { load: Seg; ready: Seg; read: Seg }[][];
  mma: Seg[];
  epi: Seg[];
  busy: number;
  waitData: number;
  waitTmem: number;
};

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulate(
  v: Variant,
  latency: number,
  horizon: number,
): SimResult {
  const rand = mulberry32(642);
  const perK = v.mma.reduce((a, b) => a + b, 0);
  const loadEnd: number[] = [];
  const mmaStart: number[] = [];
  const mmaEnd: number[] = [];
  const loadStart: number[] = [];
  const epiEnd: number[] = [];
  const stages: SimResult["stages"] = Array.from({ length: v.depth }, () => []);
  const mma: Seg[] = [];
  const epi: Seg[] = [];
  let prevLoadEnd = 0;
  let waitData = 0;
  let waitTmem = 0;

  for (let i = 0; ; i++) {
    const t = Math.floor(i / K_TILES);
    const k = i % K_TILES;
    const s = i % v.depth;
    // ---- load ----
    let ls = i >= v.depth ? mmaEnd[i - v.depth] : 0;
    let blockedByEpi = false;
    if (!v.warpSpec && t > 0 && epiEnd[t - 1] >= ls) {
      ls = epiEnd[t - 1];
      blockedByEpi = true;
    }
    if (!v.warpSpec && v.depth === 1 && i > 0) ls = Math.max(ls, mmaEnd[i - 1]);
    const jitter = (rand() - 0.5) * latency * 0.5;
    const lat = v.syncLoad ? latency * 1.5 + 1 : latency + jitter;
    const le = Math.max(ls + lat, prevLoadEnd + v.bytes);
    prevLoadEnd = le;
    loadStart.push(ls);
    loadEnd.push(le);
    // ---- MMA ----
    const coreFree = i > 0 ? mmaEnd[i - 1] : 0;
    const tmemFree = k === 0 && t > 0 ? epiEnd[t - 1] : 0;
    const ms = Math.max(le, coreFree, tmemFree);
    // attribute the idle gap to whichever dependency arrived last
    const gap = ms - coreFree;
    if (gap > 0) {
      // without warp specialization, loads that queued behind the epilogue
      // are a writeback stall too
      if (
        (tmemFree >= le && tmemFree > coreFree) ||
        (blockedByEpi && k < v.depth)
      )
        waitTmem += gap;
      else waitData += gap;
    }
    mmaStart.push(ms);
    mmaEnd.push(ms + perK);
    let c0 = ms;
    v.mma.forEach((d, c) => {
      mma.push({ start: c0, end: c0 + d, tile: t, k, consumer: c });
      c0 += d;
    });
    stages[s].push({
      load: { start: ls, end: le, tile: t, k },
      ready: { start: le, end: ms, tile: t, k },
      read: { start: ms, end: ms + perK, tile: t, k },
    });
    // ---- epilogue ----
    if (k === K_TILES - 1) {
      const es = Math.max(ms + perK, t > 0 ? epiEnd[t - 1] : 0);
      epiEnd.push(es + v.epi);
      epi.push({ start: es, end: es + v.epi, tile: t, k });
    }
    if (ls > horizon && ms > horizon) break;
  }

  const clip = (a: number, b: number) =>
    Math.max(0, Math.min(b, horizon) - Math.max(a, 0));
  const busy = mma.reduce((acc, m) => acc + clip(m.start, m.end), 0) / horizon;
  const idle = 1 - busy;
  const tot = waitData + waitTmem || 1;
  return {
    stages,
    mma,
    epi,
    busy,
    waitData: (idle * waitData) / tot,
    waitTmem: (idle * waitTmem) / tot,
  };
}
