import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Pause, Play, Reset, StepFwd } from "../icons";

/*
 * Step-by-step replays of the three ATLAS data structures. They re-run the same algorithms as
 * server/src/ds/* on a small sample in the browser, only to visualise each step; every timing on
 * this page comes from the server implementation.
 */

/* ------------------------------------------------------------------ playback */
export function usePlayback(n: number, speed = 900) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setI(0); setPlaying(false); }, [n]);
  useEffect(() => {
    if (!playing) return;
    if (i >= n - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI(x => Math.min(n - 1, x + 1)), speed);
    return () => clearTimeout(t);
  }, [playing, i, n, speed]);
  return { i, setI, playing, setPlaying };
}

export function Controls({ pb, n, caption }: { pb: ReturnType<typeof usePlayback>; n: number; caption: ReactNode }) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="ctl" onClick={() => pb.setPlaying(p => !p)} aria-label={pb.playing ? "Pause" : "Play"}>{pb.playing ? <Pause width={16} height={16} /> : <Play width={16} height={16} />}</button>
        <button className="ctl" onClick={() => { pb.setPlaying(false); pb.setI(x => Math.min(n - 1, x + 1)); }} aria-label="Next step" disabled={pb.i >= n - 1}><StepFwd width={16} height={16} /></button>
        <button className="ctl" onClick={() => { pb.setPlaying(false); pb.setI(0); }} aria-label="Restart"><Reset width={16} height={16} /></button>
        <input type="range" min={0} max={Math.max(0, n - 1)} value={pb.i} onChange={e => { pb.setPlaying(false); pb.setI(+e.target.value); }} className="flex-1 min-w-[140px] accent-[#DDB77B]" aria-label="Step" />
        <span className="mono text-xs text-fg-2 w-20 text-right">step {pb.i + 1}/{n}</span>
      </div>
      <p className="mono text-[13px] text-fg min-h-[40px] border-l border-gold pl-3" aria-live="polite">{caption}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ heap Top-k */
type HeapStep = { item: { name: string; likes: number }; heap: { name: string; likes: number }[]; msg: string; changed: number[] };

function heapTrace(items: { name: string; likes: number }[], k: number): HeapStep[] {
  const a: { name: string; likes: number }[] = [];
  const worse = (x: { likes: number; name: string }, y: { likes: number; name: string }) => x.likes < y.likes || (x.likes === y.likes && x.name > y.name);
  const steps: HeapStep[] = [];
  const up = (i: number, ch: number[]) => { while (i > 0) { const p = (i - 1) >> 1; if (!worse(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; ch.push(i, p); i = p; } };
  const down = (i: number, ch: number[]) => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && worse(a[l], a[m])) m = l; if (r < a.length && worse(a[r], a[m])) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; ch.push(i, m); i = m; } };
  for (const it of items) {
    const ch: number[] = [];
    let msg: string;
    if (a.length < k) { a.push(it); up(a.length - 1, ch); msg = `push ${it.name} (${it.likes}): heap not full yet, sift up`; }
    else if (worse(a[0], it)) { const old = a[0]; a[0] = it; down(0, ch); msg = `${it.name} (${it.likes}) beats root ${old.name} (${old.likes}): replace root, sift down`; }
    else msg = `${it.name} (${it.likes}) ≤ root ${a[0].name} (${a[0].likes}): skip`;
    steps.push({ item: it, heap: a.map(x => ({ ...x })), msg, changed: [...new Set(ch)] });
  }
  return steps;
}

export function HeapViz({ sample }: { sample: { name: string; likes: number }[] }) {
  const [k, setK] = useState(4);
  const steps = useMemo(() => heapTrace(sample, k), [sample, k]);
  const pb = usePlayback(steps.length, 1100);
  const s = steps[pb.i];
  if (!s) return null;
  const pos = (i: number) => { const depth = Math.floor(Math.log2(i + 1)); const first = 2 ** depth - 1; const slots = 2 ** depth; return { x: ((i - first + 0.5) / slots) * 300, y: 22 + depth * 40 }; };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-2">Top-{k} by likes over {sample.length} real places. The root holds the weakest of the current top.</p>
        <label className="flex items-center gap-3 text-sm">k <input type="range" min={2} max={7} value={k} onChange={e => setK(+e.target.value)} className="accent-[#DDB77B]" aria-label="k" /><span className="mono w-4">{k}</span></label>
      </div>
      <div className="grid md:grid-cols-[1fr_220px] gap-5">
        <svg viewBox="0 0 300 130" className="w-full h-auto max-h-[300px] rounded-lg bg-bg border border-line" role="img" aria-label="Min-heap as a tree">
          {s.heap.map((_, i) => i > 0 && (() => { const a = pos(i), b = pos((i - 1) >> 1); return <line key={`l${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#3B473E" strokeWidth={0.4} />; })())}
          {s.heap.map((n, i) => { const p = pos(i); const hot = s.changed.includes(i) || (i === 0); return (
            <motion.g key={n.name} initial={false} animate={{ x: p.x, y: p.y }} transition={{ duration: .5, ease: [0.22, 1, 0.36, 1] }}>
              <circle r={7.5} fill={i === 0 ? "#DDB77B" : hot ? "#354A3B" : "#202720"} stroke={hot ? "#DDB77B" : "#3B473E"} strokeWidth={0.5} />
              <text textAnchor="middle" dy="1.2" fontSize="4.2" fill={i === 0 ? "#17140d" : "#F0EFE6"} fontFamily="IBM Plex Mono">{n.likes}</text>
              <text textAnchor="middle" dy="12" fontSize="3" fill="#A5AA9F">{n.name.slice(0, 14)}</text>
            </motion.g>); })}
        </svg>
        <div className="grid gap-2 content-start">
          <span className="eyebrow !text-[10px]">Array (index → value)</span>
          {s.heap.map((n, i) => (
            <div key={n.name} className={`flex justify-between mono text-xs px-3 py-2 rounded-md border ${i === 0 ? "border-gold/60 text-gold" : "border-line"}`}><span>[{i}]</span><span className="truncate mx-2">{n.name}</span><span>{n.likes}</span></div>
          ))}
          <span className="meta mt-2">parent(i) = (i − 1) &gt;&gt; 1 · children 2i+1, 2i+2</span>
        </div>
      </div>
      <Controls pb={pb} n={steps.length} caption={s.msg} />
    </div>
  );
}

/* ------------------------------------------------------------------ trie */
type TNode = { ch: string; kids: Map<string, TNode>; words: string[]; id: string };
function buildTrie(words: string[]) {
  const root: TNode = { ch: "·", kids: new Map(), words: [], id: "" };
  for (const w of words) {
    let n = root;
    for (const c of w.toLowerCase()) { if (!n.kids.has(c)) n.kids.set(c, { ch: c, kids: new Map(), words: [], id: n.id + c }); n = n.kids.get(c)!; }
    n.words.push(w);
  }
  return root;
}
export function TrieViz({ words }: { words: string[] }) {
  const [prefix, setPrefix] = useState("ma");
  const root = useMemo(() => buildTrie(words), [words]);
  const DEPTH = 4;
  // layout: leaves (or depth cut-offs) spread left to right
  const layout = useMemo(() => {
    const nodes: { id: string; ch: string; x: number; y: number; parent?: string; end: boolean }[] = [];
    let leaf = 0;
    const walk = (n: TNode, d: number, parent?: string): number => {
      const kids = d < DEPTH ? [...n.kids.values()].sort((a, b) => a.ch.localeCompare(b.ch)) : [];
      let x: number;
      if (!kids.length) x = leaf++;
      else { const xs = kids.map(k => walk(k, d + 1, n.id)); x = (xs[0] + xs[xs.length - 1]) / 2; }
      nodes.push({ id: n.id, ch: n.ch, x, y: d, parent, end: n.words.length > 0 });
      return x;
    };
    walk(root, 0);
    return { nodes, width: Math.max(1, leaf) };
  }, [root]);
  // steps: walk the prefix, then collect matches depth-first
  const steps = useMemo(() => {
    const out: { path: string[]; msg: string; found: string[] }[] = [];
    let n = root; const path = [""];
    const p = prefix.toLowerCase();
    if (!p) return [{ path, msg: "Empty prefix → [] (edge case)", found: [] }];
    for (const c of p) {
      const next = n.kids.get(c);
      if (!next) { out.push({ path: [...path], msg: `No child '${c}' under '${n.id || "root"}' → no place starts with "${prefix}"`, found: [] }); return out; }
      n = next; path.push(n.id);
      out.push({ path: [...path], msg: `follow '${c}' → node "${n.id}" (${n.kids.size} child${n.kids.size === 1 ? "" : "ren"})`, found: [] });
    }
    const found: string[] = []; const stack = [n];
    while (stack.length) { const cur = stack.pop()!; found.push(...cur.words); [...cur.kids.values()].forEach(k => stack.push(k)); }
    out.push({ path: [...path], msg: `DFS under "${n.id}" collects ${found.length} match${found.length === 1 ? "" : "es"}: O(p + m)`, found });
    return out;
  }, [root, prefix]);
  const pb = usePlayback(steps.length, 900);
  const s = steps[Math.min(pb.i, steps.length - 1)];
  const X = (x: number) => 10 + (x / Math.max(1, layout.width - 1)) * 280;
  const Y = (y: number) => 14 + y * 27;
  const byId = new Map(layout.nodes.map(n => [n.id, n]));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-2">{words.length} real place names, first {DEPTH} levels drawn. Type a prefix and play.</p>
        <input className="input !w-48 !h-10 mono" value={prefix} onChange={e => setPrefix(e.target.value.slice(0, 8))} aria-label="Prefix" placeholder="prefix" />
      </div>
      <svg viewBox="0 0 300 134" className="w-full h-auto rounded-lg bg-bg border border-line" role="img" aria-label="Trie">
        {layout.nodes.map(n => { if (n.parent === undefined) return null; const p = byId.get(n.parent)!; const on = s.path.includes(n.id) && s.path.includes(p.id);
          return <line key={`e${n.id}`} x1={X(p.x)} y1={Y(p.y)} x2={X(n.x)} y2={Y(n.y)} stroke={on ? "#DDB77B" : "#2B342D"} strokeWidth={on ? 1.6 : 1} vectorEffect="non-scaling-stroke" />; })}
        {layout.nodes.map(n => { const on = s.path.includes(n.id); return (
          <g key={n.id}>
            <circle cx={X(n.x)} cy={Y(n.y)} r={on ? 5.4 : 4.4} fill={on ? "#DDB77B" : n.end ? "#354A3B" : "#202720"} stroke={on ? "#DDB77B" : "#3B473E"} strokeWidth={0.3} />
            <text x={X(n.x)} y={Y(n.y) + 1.8} textAnchor="middle" fontSize="5" fill={on ? "#17140d" : "#A5AA9F"} fontFamily="IBM Plex Mono">{n.ch}</text>
          </g>); })}
      </svg>
      <div className="flex flex-wrap gap-2 min-h-8">{s.found.map(w => <span key={w} className="tag !text-fg">{w}</span>)}</div>
      <Controls pb={pb} n={steps.length} caption={s.msg} />
    </div>
  );
}

/* ------------------------------------------------------------------ hash table */
function djb2(s: string, m: number) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Math.abs(h) % m; }
export function HashViz({ ids }: { ids: number[] }) {
  const steps = useMemo(() => {
    let m = 4; let table: number[][] = Array.from({ length: m }, () => []); let count = 0;
    const out: { table: number[][]; m: number; msg: string; hot?: [number, number] }[] = [];
    for (const id of ids) {
      const b = djb2(String(id), m);
      const collision = table[b].length > 0;
      table[b] = [id, ...table[b]]; count++;
      out.push({ table: table.map(x => [...x]), m, hot: [b, id], msg: `set(${id}): djb2("${id}") mod ${m} = ${b}${collision ? " → collision, chained in front" : ""} · load ${(count / m).toFixed(2)}` });
      if (count / m > 0.75) {
        m *= 2; const old = table; table = Array.from({ length: m }, () => []);
        old.flat().reverse().forEach(x => { const nb = djb2(String(x), m); table[nb] = [x, ...table[nb]]; });
        out.push({ table: table.map(x => [...x]), m, msg: `load ${(count / (m / 2)).toFixed(2)} > 0.75 → resize to ${m} buckets and re-insert all ${count} keys (amortised O(1))` });
      }
    }
    return out;
  }, [ids]);
  const pb = usePlayback(steps.length, 900);
  const s = steps[pb.i];
  if (!s) return null;
  return (
    <div className="grid gap-5">
      <p className="text-sm text-fg-2">Inserting {ids.length} real destination ids with separate chaining and resizing at load factor 0.75.</p>
      <div className="grid gap-1.5 p-4 rounded-lg bg-bg border border-line min-h-[300px] content-start overflow-x-auto">
        {s.table.map((chain, b) => (
          <div key={b} className="flex items-center gap-2">
            <span className="mono text-[11px] text-fg-3 w-8 text-right">{b}</span>
            <span className="w-3 h-6 rounded-sm border border-line-2" />
            {chain.map((id, j) => {
              const hot = s.hot && s.hot[0] === b && s.hot[1] === id;
              return <motion.span key={id} layout initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }} className={`mono text-[11px] px-2 h-6 grid place-items-center rounded-sm border ${hot ? "bg-gold text-[#17140d] border-gold" : "border-line-2 text-fg"}`}>{id}{j < chain.length - 1 ? "" : ""}</motion.span>;
            })}
          </div>
        ))}
      </div>
      <Controls pb={pb} n={steps.length} caption={s.msg} />
    </div>
  );
}
