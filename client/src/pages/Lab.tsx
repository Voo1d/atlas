import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { api, type Dest } from "../api";
import { EASE } from "../components";
import { HashViz, HeapViz, TrieViz } from "./LabViz";

type Tab = "visualise" | "bench" | "live" | "sql";
const SIZE_OPTIONS = [1_000, 5_000, 10_000, 50_000, 100_000, 200_000];

export default function Lab() {
  const [tab, setTab] = useState<Tab>("visualise");
  const tabs: [Tab, string][] = [["visualise", "Step through"], ["bench", "Benchmark"], ["live", "Live structures"], ["sql", "SQL and constraints"]];
  return (
    <div className="lab min-h-[calc(100vh-76px)] -mt-px border-t border-line">
      <div className="wrap pt-14 pb-28 grid gap-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="grid gap-3 max-w-3xl">
            <span className="mono text-xs text-gold">ATLAS / lab · v2</span>
            <h1 className="text-4xl md:text-5xl">Algorithm Lab</h1>
            <p className="text-fg-2">The machinery behind ATLAS: our own Trie, hash table and min-heap, the timing experiment from the proposal, and live SQL against PostgreSQL.</p>
          </div>
          <div className="seg" role="tablist" aria-label="Lab section">
            {tabs.map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{l}</button>)}
          </div>
        </div>
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3, ease: EASE }}>
          {tab === "visualise" && <Visualise />}
          {tab === "bench" && <Bench />}
          {tab === "live" && <Live />}
          {tab === "sql" && <Sql />}
        </motion.div>
      </div>
    </div>
  );
}

const Complexity = ({ rows }: { rows: [string, string][] }) => (
  <dl className="grid gap-px bg-line border border-line rounded-md overflow-hidden text-xs">
    {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[1fr_auto] gap-3 bg-surface px-3 py-2"><dt className="text-fg-2">{k}</dt><dd className="mono text-gold">{v}</dd></div>)}
  </dl>
);

/* ---------- step-by-step visualisations ---------- */
function Visualise() {
  const [list, setList] = useState<Dest[]>([]);
  useEffect(() => { api<Dest[]>("/destinations?sort=name").then(setList); }, []);
  const heapSample = useMemo(() => list.filter((_, i) => i % 9 === 2).slice(0, 10).map(d => ({ name: d.name, likes: d.likes })), [list]);
  const trieWords = useMemo(() => list.filter(d => /^[mbcs]/i.test(d.name)).slice(0, 16).map(d => d.name), [list]);
  const ids = useMemo(() => list.filter((_, i) => i % 11 === 0).slice(0, 9).map(d => d.id), [list]);
  if (!list.length) return <div className="h-96 panel animate-pulse" />;
  const card = (title: string, file: string, rows: [string, string][], body: React.ReactNode) => (
    <section className="panel p-6 md:p-8 grid gap-6 lg:grid-cols-[260px_1fr]">
      <div className="grid gap-4 content-start">
        <h2 className="text-2xl">{title}</h2>
        <span className="mono text-xs text-fg-3">{file}</span>
        <Complexity rows={rows} />
      </div>
      <div className="min-w-0">{body}</div>
    </section>
  );
  return (
    <div className="grid gap-6">
      <p className="text-sm text-fg-3">These replays re-run the same algorithms as the server on a small sample so every step can be seen. All timings in the Benchmark tab come from the server implementation.</p>
      {card("Min-heap Top-k", "server/src/ds/MinHeap.ts", [["push / pop", "O(log k)"], ["Top-k over n", "O(n log k)"], ["Extra memory", "O(k)"]], <HeapViz sample={heapSample} />)}
      {card("Trie prefix search", "server/src/ds/Trie.ts", [["insert", "O(L)"], ["startsWith", "O(p + m)"], ["Linear scan", "O(n · p)"]], <TrieViz words={trieWords} />)}
      {card("Hash table", "server/src/ds/HashTable.ts", [["get / set (average)", "O(1)"], ["worst case", "O(n)"], ["resize", "O(n), amortised O(1)"]], <HashViz ids={ids} />)}
    </div>
  );
}

/* ---------- benchmark ---------- */
function Bars({ rows, a, b, la, lb, unit }: { rows: any[]; a: string; b: string; la: string; lb: string; unit: string }) {
  const max = Math.max(...rows.flatMap(r => [r[a], r[b]]));
  return (
    <div className="grid gap-5">
      <div className="flex gap-5 text-xs text-fg-2"><span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-fg-3" />{la}</span><span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-gold" />{lb}</span></div>
      {rows.map(r => (
        <div key={r.n} className="grid gap-1.5">
          <div className="meta">n = {r.n.toLocaleString("en-US")}</div>
          {[[a, "bg-fg-3"], [b, "bg-gold"]].map(([k, c]) => (
            <div key={k} className="flex items-center gap-3">
              <div className="flex-1 h-2 rounded-sm bg-raised overflow-hidden"><motion.div className={`h-full ${c}`} initial={{ width: 0 }} animate={{ width: `${Math.max(1, (r[k] / max) * 100)}%` }} transition={{ duration: .8, ease: EASE }} /></div>
              <div className="w-32 shrink-0 text-right mono text-xs">{r[k]} <span className="text-fg-3">{unit}</span></div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Bench() {
  const [sizes, setSizes] = useState<number[]>([1_000, 10_000, 50_000, 100_000]);
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const run = async (s = sizes) => { setBusy(true); try { setData(await api(`/bench?sizes=${s.join(",")}`)); } finally { setBusy(false); } };
  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (n: number) => setSizes(s => (s.includes(n) ? s.filter(x => x !== n) : [...s, n].sort((a, b) => a - b)));
  return (
    <div className="grid gap-6">
      <div className="panel p-5 grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid gap-1"><span className="mono text-xs text-fg-3">dataset sizes (n)</span>
            <div className="flex flex-wrap gap-2">{SIZE_OPTIONS.map(n => <button key={n} className="chip mono !text-xs" aria-pressed={sizes.includes(n)} onClick={() => toggle(n)}>{n.toLocaleString("en-US")}</button>)}</div></div>
          <button className="btn btn-gold" disabled={busy || !sizes.length} onClick={() => run()}>{busy ? "Running on the server" : "Run benchmark"}</button>
        </div>
        <p className="text-xs text-fg-3">Three warm-up runs are discarded, then the median of 7 timed runs is reported. Both methods use the same generated names; results are checked for equality.</p>
      </div>
      {!data ? <div className="h-80 panel animate-pulse" /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="panel p-6 md:p-8 grid gap-6 lg:col-span-2">
            <div className="flex flex-wrap items-end justify-between gap-4"><div className="grid gap-1"><h2 className="text-2xl">Trie prefix search vs linear scan</h2><p className="text-sm text-fg-2">Median time per query</p></div><Complexity rows={[["Trie", "O(p + m)"], ["Linear scan", "O(n · p)"]]} /></div>
            <div className="grid gap-10 lg:grid-cols-2">
              <Bars rows={data.search} a="linearMs" b="trieMs" la="Linear scan" lb="Trie" unit="ms" />
              <div className="overflow-x-auto">
                <table className="w-full text-sm mono">
                  <thead className="text-left text-[11px] text-fg-3"><tr><th className="pb-3 font-medium">n</th><th className="pb-3 font-medium">build</th><th className="pb-3 font-medium">nodes</th><th className="pb-3 font-medium">memory</th><th className="pb-3 font-medium">same</th></tr></thead>
                  <tbody>{data.search.map((r: any) => (
                    <tr key={r.n} className="border-t border-line"><td className="py-2.5">{r.n.toLocaleString("en-US")}</td><td>{r.buildMs} ms</td><td>{r.trieNodes.toLocaleString("en-US")}</td><td>{r.trieMB ?? "n/a"} MB</td><td className={r.sameResults ? "text-ok" : "text-bad"}>{r.sameResults ? "yes" : "NO"}</td></tr>))}</tbody>
                </table>
                <p className="text-xs text-fg-3 mt-4">The Trie answers faster but costs build time and memory: a trade of memory for speed.</p>
              </div>
            </div>
          </section>
          <section className="panel p-6 md:p-8 grid gap-6 content-start">
            <div className="grid gap-1"><h2 className="text-2xl">Heap Top-10 vs full sort</h2><p className="text-sm text-fg-2">Same Top-10 at every size: <span className={data.topk.every((r: any) => r.sameResults) ? "text-ok" : "text-bad"}>{data.topk.every((r: any) => r.sameResults) ? "yes" : "no"}</span></p></div>
            <Bars rows={data.topk} a="sortMs" b="heapMs" la="Full sort O(n log n)" lb="Min-heap O(n log k)" unit="ms" />
          </section>
          <section className="panel p-6 md:p-8 grid gap-6 content-start">
            <div className="grid gap-1"><h2 className="text-2xl">Hash table vs array lookup</h2><p className="text-sm text-fg-2">Median time per lookup</p></div>
            <Bars rows={data.lookup} a="arrayMs" b="hashMs" la="Array scan O(n)" lb="Hash table O(1)" unit="ms" />
          </section>
        </div>
      )}
    </div>
  );
}

/* ---------- live structures ---------- */
function Live() {
  const [q, setQ] = useState("");
  const [sug, setSug] = useState<any>(null);
  const [id, setId] = useState("12");
  const [quick, setQuick] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  useEffect(() => { api("/ds/stats").then(setStats); }, []);
  useEffect(() => { api(`/search/suggest?q=${encodeURIComponent(q)}`).then(setSug); }, [q]);
  useEffect(() => { api(`/quick/${id}`).then(setQuick).catch(e => setQuick({ error: e.message })); }, [id]);
  return (
    <div className="grid gap-6 lg:grid-cols-3 items-start">
      <section className="panel p-6 grid gap-4">
        <h2 className="text-xl">Trie · GET /api/search/suggest</h2>
        <label className="field">Prefix<input className="input mono" placeholder="mou, ba, uz" value={q} onChange={e => setQ(e.target.value)} /></label>
        <p className="meta" aria-live="polite">{q ? sug && `${sug.results.length} result(s) · ${sug.ms} ms` : "An empty search returns nothing"}</p>
        <ul className="grid">{sug?.results.map((r: any) => <li key={r.id} className="text-sm flex justify-between border-t border-line py-2"><span>{r.name}</span><span className="mono text-fg-3">#{r.id}</span></li>)}</ul>
        {q && sug?.results.length === 0 && <p className="text-sm text-warn">Unknown name, no match</p>}
      </section>
      <section className="panel p-6 grid gap-4">
        <h2 className="text-xl">Hash table · GET /api/quick/:id</h2>
        <label className="field">Place ID<input className="input mono" type="number" value={id} onChange={e => setId(e.target.value)} /></label>
        {quick?.error ? <p className="text-sm text-warn">{quick.error} This ID does not exist.</p> : quick && (
          <div className="grid gap-1"><p className="font-semibold">{quick.name}</p><p className="text-sm text-fg-3">{quick.country}</p><p className="meta !text-ok mt-1">found in {quick.ms} ms</p></div>
        )}
      </section>
      <section className="panel p-6 grid gap-4">
        <h2 className="text-xl">In-memory index</h2>
        {stats && (
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            {[["Places indexed", stats.places], ["Hash buckets", stats.hashBuckets], ["Trie nodes", stats.trieNodes], ["Index build", `${stats.buildMs} ms`]].map(([l, v]) => (
              <div key={l as string} className="contents"><dt className="text-fg-2">{l}</dt><dd className="mono text-right">{v}</dd></div>
            ))}
          </dl>
        )}
        <p className="text-xs text-fg-3">Rebuilt from PostgreSQL whenever a like, review or approval changes the data.</p>
      </section>
    </div>
  );
}

/* ---------- SQL lab ---------- */
function Sql() {
  const [meta, setMeta] = useState<any>(null);
  const [sel, setSel] = useState(1);
  const [res, setRes] = useState<any>(null);
  const [cases, setCases] = useState<Record<string, any>>({});
  useEffect(() => { api("/sql/queries").then(setMeta); }, []);
  useEffect(() => { api("/sql/run", { body: { id: sel } }).then(setRes).catch(e => setRes({ error: e.message })); }, [sel]);
  if (!meta) return null;
  const q = meta.queries.find((x: any) => x.id === sel);
  return (
    <div className="grid gap-6">
      <section className="panel p-6 md:p-8 grid gap-5">
        <h2 className="text-2xl">Core queries</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Query">{meta.queries.map((x: any) => (
          <button key={x.id} aria-pressed={sel === x.id} onClick={() => setSel(x.id)} className="chip">{x.id}. {x.title}</button>))}</div>
        <pre className="bg-bg border border-line text-fg-2 p-5 rounded-md text-[13px] overflow-x-auto leading-relaxed mono">{q.sql}</pre>
        {res?.error ? <p className="text-bad">{res.error}</p> : res && (
          <div className="overflow-x-auto">
            <p className="meta mb-3">{res.rows.length} row(s) · {res.ms} ms</p>
            <table className="w-full text-sm"><thead className="text-left text-[11px] text-fg-3"><tr>{res.columns.map((c: string) => <th key={c} className="pb-2 pr-6 font-medium mono">{c}</th>)}</tr></thead>
              <tbody>{res.rows.map((r: any, i: number) => (<tr key={i} className="border-t border-line">{res.columns.map((c: string) => <td key={c} className="py-2.5 pr-6 mono text-[13px]">{String(r[c] ?? "")}</td>)}</tr>))}</tbody></table>
          </div>
        )}
      </section>
      <section className="panel p-6 md:p-8 grid gap-5">
        <div className="grid gap-1"><h2 className="text-2xl">Constraint tests</h2><p className="text-fg-2 text-sm">Each test runs inside a transaction that is always rolled back.</p></div>
        <div className="grid gap-4 md:grid-cols-2">
          {meta.cases.map((c: any) => {
            const r = cases[c.id];
            return (
              <div key={c.id} className="well p-5 grid gap-3 content-start border border-line">
                <h3 className="text-base font-semibold">{c.title}</h3>
                <pre className="bg-bg text-fg-2 p-3 rounded-md text-xs overflow-x-auto whitespace-pre-wrap mono">{c.sql}</pre>
                <p className="text-sm text-fg-3">Expected: {c.expect}</p>
                <button className="btn btn-sm justify-self-start" onClick={() => { setCases(s => ({ ...s, [c.id]: null })); api("/sql/constraint", { body: { id: c.id } }).then(v => setCases(s => ({ ...s, [c.id]: v }))); }}>Run test</button>
                {r && <p role="status" className={`text-sm p-3 rounded-md ${r.rejected ? "bg-[rgb(147_194_154/.1)] text-ok" : "bg-[rgb(224_122_106/.1)] text-bad"}`}>
                  <span className="font-semibold">{r.rejected ? "Rejected by PostgreSQL" : "Accepted, the constraint did not fire"}</span><br /><span className="mono text-xs opacity-80">{r.message}</span></p>}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
