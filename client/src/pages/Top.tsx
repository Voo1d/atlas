import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { api, type Dest } from "../api";
import { EASE, Img, Reveal, useToast, useToggle } from "../components";
import { ArrowUpRight, Bookmark, ChevronDown, Heart, Star } from "../icons";

interface Res { method: string; k: number; ms: number; total: number; places: Dest[] }
interface TopKRow { n: number; heapMs: number; sortMs: number; sameResults: boolean }

function Podium({ d, rank, tall }: { d: Dest; rank: number; tall?: boolean }) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, ease: EASE, delay: rank === 1 ? .1 : rank === 2 ? .2 : .3 }}
      className={`${tall ? "h-[480px]" : "h-[400px]"} max-md:h-[360px]`}>
      <Link to={`/destination/${d.id}`} className="group photo block h-full">
        <Img src={d.image} className="absolute inset-0 w-full h-full group-hover:scale-[1.04]" sizes="(max-width: 768px) 100vw, 34vw" full={tall} alt="" />
        <div className="scrim scrim-strong" />
        <span className={`absolute right-5 top-2 serif leading-none text-fg/25 select-none ${tall ? "text-[190px]" : "text-[150px]"}`}>{String(rank).padStart(2, "0")}</span>
        <div className="absolute inset-x-0 bottom-0 p-7 grid gap-2">
          <span className="eyebrow eyebrow-gold">No. {rank}</span>
          <h2 className={`display ${tall ? "text-[48px]" : "text-[38px]"}`}>{d.name}</h2>
          <p className="flex items-center gap-4 text-sm text-fg/75">
            <span>{d.country}</span>
            <span className="inline-flex items-center gap-1.5"><Heart width={14} height={14} filled className="text-heart" /><span className="mono">{d.likes}</span></span>
            {d.reviews > 0 && <span className="inline-flex items-center gap-1.5"><Star width={13} height={13} filled className="text-gold" /><span className="mono">{d.avg.toFixed(1)}</span></span>}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

function Row({ d, rank, saved, onChange, toast }: { d: Dest; rank: number; saved: boolean; onChange: () => void; toast: (t: string, ok?: boolean) => void }) {
  const act = useToggle(d, onChange, toast);
  return (
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: .45, ease: EASE }}
      className="group grid grid-cols-[48px_72px_1fr_auto] md:grid-cols-[64px_96px_1fr_110px_90px_44px_44px] items-center gap-4 md:gap-6 py-4 border-b border-line">
      <span className="mono text-xl text-fg-3">{String(rank).padStart(2, "0")}</span>
      <Link to={`/destination/${d.id}`} className="block w-[72px] md:w-24 aspect-[4/3] rounded-md overflow-hidden"><Img src={d.image} className="w-full h-full group-hover:scale-[1.05]" sizes="96px" alt="" /></Link>
      <Link to={`/destination/${d.id}`} className="min-w-0"><span className="block serif text-2xl truncate group-hover:text-gold transition-colors">{d.name}</span><span className="block text-sm text-fg-2 truncate">{d.country}</span></Link>
      <span className="hidden md:inline-flex items-center gap-2 mono text-sm"><Heart width={14} height={14} filled className="text-heart" />{d.likes}</span>
      <span className="hidden md:inline-flex items-center gap-1.5 mono text-sm text-fg-2">{d.reviews > 0 ? <><Star width={13} height={13} filled className="text-gold" />{d.avg.toFixed(1)}</> : "—"}</span>
      <button className={`ctl hidden md:inline-grid ${saved ? "!text-gold !border-gold/40" : ""}`} aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save"} onClick={() => act("favorite")}><Bookmark width={16} height={16} filled={saved} /></button>
      <Link to={`/destination/${d.id}`} className="ctl" aria-label={`Open ${d.name}`}><ArrowUpRight width={16} height={16} /></Link>
    </motion.li>
  );
}

export default function Top() {
  const [k, setK] = useState(10);
  const [heap, setHeap] = useState<Res | null>(null);
  const [sort, setSort] = useState<Res | null>(null);
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState(false);
  const [bench, setBench] = useState<TopKRow[] | null>(null);
  const { toast, el } = useToast();

  const load = useCallback(async () => {
    const [h, s] = await Promise.all([api<Res>(`/top?k=${k}&method=heap`), api<Res>(`/top?k=${k}&method=sort`)]);
    setHeap(h); setSort(s);
  }, [k]);
  const loadFlags = useCallback(() => api<Dest[]>("/destinations").then(l => setSaved(new Set(l.filter(d => d.saved).map(d => d.id)))).catch(() => {}), []);
  useEffect(() => { load().catch(e => toast(e.message, false)); }, [load]);
  useEffect(() => { loadFlags(); }, [loadFlags]);
  useEffect(() => { if (open && !bench) api<{ topk: TopKRow[] }>("/bench").then(b => setBench(b.topk)); }, [open, bench]);

  const same = heap && sort && heap.places.map(p => p.id).join() === sort.places.map(p => p.id).join();
  const places = heap?.places ?? [];
  const [first, second, third] = places;
  const rest = places.slice(3);
  const maxBench = useMemo(() => Math.max(1, ...(bench ?? []).flatMap(r => [r.heapMs, r.sortMs])), [bench]);

  return (
    <div className="wrap pt-16 pb-28">
      {el}
      <div className="flex flex-wrap items-end justify-between gap-8 mb-14">
        <Reveal className="grid gap-4 max-w-2xl">
          <span className="eyebrow eyebrow-gold">Rankings</span>
          <h1 className="display text-[clamp(52px,7vw,104px)]">Most loved places.</h1>
          <p className="text-fg-2 text-lg">Ranked by likes from the ATLAS community; equal likes are ordered by id.</p>
        </Reveal>
        <label className="grid gap-3 min-w-[260px]">
          <span className="flex items-center justify-between eyebrow"><span>Show top</span><span className="mono text-fg text-base tracking-normal">{k}</span></span>
          <input type="range" min={3} max={30} value={k} onChange={e => setK(+e.target.value)} className="accent-[#DDB77B]" aria-label="Number of places (Top-K)" />
        </label>
      </div>

      {first && second && third && (
        <div className="grid gap-6 md:grid-cols-[1fr_1.12fr_1fr] items-end mb-16">
          <div className="md:order-1 order-2"><Podium d={second} rank={2} /></div>
          <div className="md:order-2 order-1"><Podium d={first} rank={1} tall /></div>
          <div className="order-3"><Podium d={third} rank={3} /></div>
        </div>
      )}

      <div className="hidden md:grid grid-cols-[64px_96px_1fr_110px_90px_44px_44px] gap-6 pb-3 border-b border-line eyebrow !text-[10px]">
        <span>Rank</span><span /><span>Destination</span><span>Likes</span><span>Rating</span><span /><span />
      </div>
      <ol>
        <AnimatePresence initial={false}>
          {rest.map((d, i) => <Row key={d.id} d={d} rank={i + 4} saved={saved.has(d.id)} onChange={loadFlags} toast={toast} />)}
        </AnimatePresence>
      </ol>

      <section className="mt-20 panel overflow-hidden">
        <button className="w-full flex items-center justify-between gap-6 p-6 md:p-8 text-left cursor-pointer" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <span className="grid gap-1"><span className="eyebrow eyebrow-gold">Data structures</span><span className="serif text-3xl">How the ranking works</span></span>
          <ChevronDown className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .45, ease: EASE }} className="overflow-hidden">
              <div className="px-6 md:px-8 pb-8 grid gap-10 lg:grid-cols-2 border-t border-line pt-8">
                <div className="grid gap-5 content-start">
                  <p className="text-fg-2 leading-relaxed">A min-heap of size k keeps the best places seen so far, with the weakest of them at the root. Each of the n places is compared with the root once; a better place replaces it. That costs <span className="mono text-fg">O(n log k)</span> time and <span className="mono text-fg">O(k)</span> memory, while sorting everything costs <span className="mono text-fg">O(n log n)</span> and <span className="mono text-fg">O(n)</span>.</p>
                  {heap && sort && (
                    <dl className="grid grid-cols-2 gap-px bg-line rounded-lg overflow-hidden border border-line">
                      {[["Heap Top-k, this page", `${heap.ms} ms`], ["Full sort, this page", `${sort.ms} ms`], ["Same result", same ? "Yes" : "No"], ["Places scanned (n)", String(heap.total)]].map(([l, v]) => (
                        <div key={l} className="bg-surface p-4"><dt className="eyebrow !text-[10px] mb-2">{l}</dt><dd className={`mono text-lg ${l === "Same result" ? (same ? "text-ok" : "text-bad") : ""}`}>{v}</dd></div>
                      ))}
                    </dl>
                  )}
                  <p className="text-sm text-fg-3">With only {heap?.total ?? "~100"} places both take hundredths of a millisecond and the built-in sort can win; the heap's advantage appears as n grows (right).</p>
                </div>
                <div className="grid gap-5 content-start">
                  <div className="flex items-center justify-between"><span className="eyebrow">Measured on generated data (median of 7)</span>
                    <span className="flex gap-4 text-xs text-fg-2"><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-gold" />Min-heap</span><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-fg-3" />Full sort</span></span></div>
                  {!bench ? <div className="h-40 rounded-lg bg-raised animate-pulse" /> : bench.map(r => (
                    <div key={r.n} className="grid gap-1.5">
                      <span className="meta">n = {r.n.toLocaleString("en-US")} {r.sameResults ? "· results identical" : "· MISMATCH"}</span>
                      {[[r.heapMs, "bg-gold"], [r.sortMs, "bg-fg-3"]].map(([v, c]) => (
                        <div key={String(c)} className="flex items-center gap-3">
                          <div className="flex-1 h-2 rounded-sm bg-raised overflow-hidden"><motion.div className={`h-full ${c}`} initial={{ width: 0 }} animate={{ width: `${Math.max(1, (Number(v) / maxBench) * 100)}%` }} transition={{ duration: .9, ease: EASE }} /></div>
                          <span className="mono text-xs w-20 text-right">{Number(v).toFixed(3)} ms</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <Link to="/lab" className="link text-sm w-fit">Open the full Algorithm Lab</Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
