/*
 * MinHash + banded LSH + min-label propagation, the deduplication pipeline from
 * CMU 10-805 HW4 (run there with Polars Cloud on 5M Common Crawl documents),
 * scaled down to a handful of documents that run in the browser.
 *
 *  shingle  -> the set of overlapping k-character substrings
 *  minhash  -> signature[i] = min over shingles of h_i(shingle)
 *  lsh      -> split the signature into b bands of r rows; equal band = candidate
 *  edges    -> per bucket, link the smallest id to every other member (a star)
 *  labels   -> each doc takes the min label among itself and its neighbors, repeat
 *  survivor -> keep the lowest-priority doc per component, plus every unmatched doc
 */

export const SEED = 137;

export function shingle(text: string, k: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + k <= text.length; i++) out.add(text.slice(i, i + k));
  return out;
}

/** Shingles in order of first appearance (for display). */
export function orderedShingles(text: string, k: number): string[] {
  return [...shingle(text, k)];
}

export function jaccard(a: Set<string>, b: Set<string>) {
  let inter = 0;
  a.forEach((s) => {
    if (b.has(s)) inter++;
  });
  const union = a.size + b.size - inter;
  return { inter, union, j: union ? inter / union : 0 };
}

/** FNV-1a over UTF-16 code units: a stable 32-bit hash of a shingle. */
function fnv1a(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Murmur3 finalizer: scrambles hash ^ key into a well-mixed 32-bit value. */
function fmix(h: number) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/** One seeded key per hash function, shared by every document. */
export function hashKeys(n: number, seed = SEED) {
  const rand = mulberry32(seed);
  return Uint32Array.from({ length: n }, rand);
}

export function signature(shingles: Set<string>, keys: Uint32Array) {
  const sig = new Uint32Array(keys.length).fill(0xffffffff);
  shingles.forEach((s) => {
    const h = fnv1a(s);
    for (let i = 0; i < keys.length; i++) {
      const v = fmix(h ^ keys[i]);
      if (v < sig[i]) sig[i] = v;
    }
  });
  return sig;
}

/** Bands where every row of the two signatures agrees. */
export function matchingBands(
  a: Uint32Array,
  b: Uint32Array,
  bands: number,
  rows: number,
) {
  const out: boolean[] = [];
  for (let j = 0; j < bands; j++) {
    let all = true;
    for (let i = j * rows; i < (j + 1) * rows; i++)
      if (a[i] !== b[i]) {
        all = false;
        break;
      }
    out.push(all);
  }
  return out;
}

/** Probability that a pair with Jaccard s shares at least one band. */
export const candidateProb = (s: number, bands: number, rows: number) =>
  1 - Math.pow(1 - Math.pow(s, rows), bands);

/** LSH buckets with more than one member, as lists of doc indices. */
export function buckets(sigs: Uint32Array[], bands: number, rows: number) {
  const map = new Map<string, number[]>();
  sigs.forEach((sig, d) => {
    for (let j = 0; j < bands; j++) {
      const key = `${j}|${Array.prototype.join.call(sig.subarray(j * rows, (j + 1) * rows), ",")}`;
      const ids = map.get(key);
      if (ids) ids.push(d);
      else map.set(key, [d]);
    }
  });
  return [...map.values()].filter((ids) => ids.length > 1);
}

/** Star edges: the smallest id in each bucket links to every other member. */
export function starEdges(bs: number[][]) {
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  bs.forEach((ids) => {
    const root = Math.min(...ids);
    ids.forEach((d) => {
      const key = `${root}-${d}`;
      if (d !== root && !seen.has(key)) {
        seen.add(key);
        edges.push([root, d]);
      }
    });
  });
  return edges;
}

/**
 * Min-label propagation (Hash-Min). Returns the label of every doc after each
 * round, starting with round 0 (each doc labeled by itself) and ending at the
 * first round in which nothing changed. Docs with no edges keep their own label.
 */
export function propagate(n: number, edges: [number, number][]) {
  let labels = Array.from({ length: n }, (_, i) => i);
  const history = [labels];
  for (let round = 0; round < 50; round++) {
    const next = [...labels];
    edges.forEach(([a, b]) => {
      next[a] = Math.min(next[a], labels[b]);
      next[b] = Math.min(next[b], labels[a]);
    });
    history.push(next);
    if (next.every((l, i) => l === labels[i])) break;
    labels = next;
  }
  return history;
}

/** Seeded random priority per doc; the lowest in each component survives. */
export const priority = (d: number, seed = SEED) =>
  fmix(fnv1a(`doc_${d}`) ^ seed);

export function survivors(labels: number[], inGraph: Set<number>) {
  const best = new Map<number, number>();
  labels.forEach((l, d) => {
    if (!inGraph.has(d)) return;
    const cur = best.get(l);
    if (cur === undefined || priority(d) < priority(cur)) best.set(l, d);
  });
  return labels.map((l, d) => !inGraph.has(d) || best.get(l) === d);
}
