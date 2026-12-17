import { Trie } from "./ds/Trie.js";
import { HashTable } from "./ds/HashTable.js";
import { fullSortTopK, heapTopK } from "./ds/MinHeap.js";

/** Tiny deterministic PRNG so every run uses identical data (fair comparison). */
function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const SYL = ["ka", "lo", "mi", "ra", "tu", "ve", "sa", "no", "bi", "zu", "an", "el", "or", "ta", "su", "pa", "ge"];

function fakeNames(n: number, rand: () => number): string[] {
  return Array.from({ length: n }, () => {
    let s = "";
    const k = 2 + Math.floor(rand() * 4);
    for (let i = 0; i < k; i++) s += SYL[Math.floor(rand() * SYL.length)];
    return s + (rand() < 0.5 ? " " + SYL[Math.floor(rand() * SYL.length)] + SYL[Math.floor(rand() * SYL.length)] : "");
  });
}

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const gc = () => (globalThis as any).gc?.();

/** Warm-up runs are discarded, then `reps` timed runs; returns the median in ms. */
function timeMedian(fn: () => void, warmups = 3, reps = 7): number {
  for (let i = 0; i < warmups; i++) fn();
  const t: number[] = [];
  for (let i = 0; i < reps; i++) { const t0 = performance.now(); fn(); t.push(performance.now() - t0); }
  return median(t);
}

export const SIZES = [1_000, 10_000, 50_000, 100_000];

export interface SearchRow {
  n: number; linearMs: number; trieMs: number; buildMs: number; trieNodes: number; trieMB: number | null; sameResults: boolean;
}

/** Comparison experiment: Trie prefix search vs linear scan (median ms per query). */
export function benchSearch(sizes: number[] = SIZES): SearchRow[] {
  const rand = rng(7);
  return sizes.map(n => {
    const names = fakeNames(n, rand).map(s => s.toLowerCase());
    gc(); const before = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    const trie = new Trie();
    names.forEach((s, i) => trie.insert(s, i));
    const buildMs = performance.now() - t0;
    gc(); const after = process.memoryUsage().heapUsed;

    const prefixes = Array.from({ length: 50 }, () => names[Math.floor(rand() * n)].slice(0, 3));
    const linear = (p: string) => { const out: number[] = []; for (let i = 0; i < names.length; i++) if (names[i].startsWith(p)) out.push(i); return out; };

    let same = true;
    for (const p of prefixes) {
      const a = linear(p).sort((x, y) => x - y), b = trie.startsWith(p).sort((x, y) => x - y);
      if (a.length !== b.length || a.some((v, i) => v !== b[i])) { same = false; break; }
    }
    const per = (fn: (p: string) => unknown) => timeMedian(() => prefixes.forEach(p => fn(p))) / prefixes.length;
    return {
      n, linearMs: +per(linear).toFixed(4), trieMs: +per(p => trie.startsWith(p)).toFixed(4),
      buildMs: +buildMs.toFixed(1), trieNodes: trie.nodeCount,
      trieMB: (globalThis as any).gc ? +((after - before) / 1048576).toFixed(1) : null, sameResults: same,
    };
  });
}

export interface TopKRow { n: number; heapMs: number; sortMs: number; sameResults: boolean }

/** Heap Top-10 vs full sort Top-10 on random like counts (median ms). */
export function benchTopK(k = 10, sizes: number[] = SIZES): TopKRow[] {
  const rand = rng(11);
  const rank = (a: { id: number; likes: number }, b: { id: number; likes: number }) => b.likes - a.likes || a.id - b.id;
  return sizes.map(n => {
    const data = Array.from({ length: n }, (_, id) => ({ id, likes: Math.floor(rand() * 5000) }));
    const a = heapTopK(data, k, rank), b = fullSortTopK(data, k, rank);
    return {
      n, heapMs: +timeMedian(() => heapTopK(data, k, rank)).toFixed(3),
      sortMs: +timeMedian(() => fullSortTopK(data, k, rank)).toFixed(3),
      sameResults: a.length === b.length && a.every((v, i) => v.id === b[i].id),
    };
  });
}

export interface LookupRow { n: number; arrayMs: number; hashMs: number }

/** Hash table lookup vs scanning an array (median ms per lookup). */
export function benchLookup(sizes: number[] = SIZES): LookupRow[] {
  const rand = rng(5);
  return sizes.map(n => {
    const arr = Array.from({ length: n }, (_, i) => ({ id: i * 7 + 1, v: i }));
    const ht = new HashTable<number, number>();
    arr.forEach(o => ht.set(o.id, o.v));
    const keys = Array.from({ length: 200 }, () => arr[Math.floor(rand() * n)].id);
    const per = (fn: (k: number) => unknown) => timeMedian(() => keys.forEach(k => fn(k))) / keys.length;
    return { n, arrayMs: +per(k => arr.find(o => o.id === k)).toFixed(5), hashMs: +per(k => ht.get(k)).toFixed(5) };
  });
}

export const runAll = (sizes: number[] = SIZES) => ({ sizes, search: benchSearch(sizes), topk: benchTopK(10, sizes), lookup: benchLookup(sizes) });

// `npm run bench` prints the tables
if (process.argv[1]?.endsWith("bench.ts")) {
  const r = runAll();
  console.log("\nTrie vs linear scan (median ms per query)"); console.table(r.search);
  console.log("\nHeap Top-10 vs full sort (median ms)"); console.table(r.topk);
  console.log("\nHash table vs array lookup (median ms per lookup)"); console.table(r.lookup);
}
