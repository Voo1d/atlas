import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { api, label, thumb, type Dest } from "../api";
import { DestCard, EASE, Img, MapView, Rating, useToast } from "../components";
import { CategoryIcon, ChevronLeft, ChevronRight, Close, Grid, MapIcon, Pin, Search } from "../icons";

interface Meta { countries: { country: string; n: number }[]; tags: { name: string; n: number }[]; stats: { destinations: number }; continents: string[] }

export default function Explore() {
  const [sp, setSp] = useSearchParams();
  const [items, setItems] = useState<Dest[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [view, setView] = useState<"grid" | "map">("grid");
  const [loading, setLoading] = useState(true);
  // which filter set the shown items belong to: the grid crossfades only when this changes, after the data has arrived
  const [shownKey, setShownKey] = useState("");
  const [picked, setPicked] = useState<(Dest & { ms: number }) | null>(null);
  const [qLocal, setQLocal] = useState(sp.get("q") ?? "");
  const { toast, el } = useToast();
  const cats = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const q = sp.get("q") ?? "", country = sp.get("country") ?? "", tag = sp.get("tag") ?? "", tags = sp.get("tags") ?? "", group = sp.get("group") ?? "";
  const continent = sp.get("continent") ?? "", sort = sp.get("sort") ?? "popular", minRating = sp.get("minRating") ?? "";
  const set = (k: string, v: string, also: Record<string, string> = {}) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    Object.entries(also).forEach(([a, b]) => (b ? n.set(a, b) : n.delete(a)));
    setSp(n, { replace: true });
  };
  const filtered = !!(q || country || tag || tags || continent || minRating);
  // remember the filtered view so "Explore" on a destination page returns to it
  useEffect(() => { sessionStorage.setItem("atlas_explore", `/explore${sp.toString() ? `?${sp}` : ""}`); }, [sp]);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (q) p.set("q", q); if (country) p.set("country", country); if (tag) p.set("tag", tag);
    if (tags) p.set("tags", tags); if (continent) p.set("continent", continent);
    if (minRating) p.set("minRating", minRating); p.set("sort", sort);
    const data = await api<Dest[]>(`/destinations?${p}`);
    setItems(data); setShownKey(p.toString()); setLoading(false);
  }, [q, country, tag, tags, continent, sort, minRating]);

  useEffect(() => { load().catch(e => toast(e.message, false)); }, [load]);
  useEffect(() => { api("/meta").then(setMeta); }, []);
  // search as you type, debounced into the URL
  useEffect(() => { const t = setTimeout(() => { if (qLocal !== q) set("q", qLocal); }, 250); return () => clearTimeout(t); }, [qLocal]); // eslint-disable-line

  const checkEdges = () => {
    const c = cats.current; if (!c) return;
    setEdges({ start: c.scrollLeft < 8, end: c.scrollLeft > c.scrollWidth - c.clientWidth - 8 });
  };
  useEffect(() => { checkEdges(); }, [meta]);
  const scrollCats = (dir: 1 | -1) => cats.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  const pick = useCallback(async (id: number) => { setPicked(await api(`/quick/${id}`)); }, []);
  const points = useMemo(() => items.map(d => ({ id: d.id, name: d.name, lat: d.lat, lon: d.lon, sub: d.country })), [items]);
  const catList = useMemo(() => [...(meta?.tags ?? [])].sort((a, b) => b.n - a.n), [meta]);

  return (
    <div>
      {el}
      {/* header */}
      <header className="wrap pt-10 md:pt-12 pb-6 grid gap-6">
        <motion.h1 className="display text-[clamp(40px,5vw,72px)]" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, ease: EASE }}>
          Find your next <span className="italic text-gold/85">discovery.</span>
        </motion.h1>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div className="relative flex-1 min-w-[260px] max-w-3xl">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-fg-3 pointer-events-none" width={18} height={18} />
            <input className="input !h-14 !pl-13 !pr-12 !text-base" placeholder="Search by name, country or description" aria-label="Search destinations"
              value={qLocal} onChange={e => setQLocal(e.target.value)} />
            {qLocal && <button className="absolute right-3 top-1/2 -translate-y-1/2 ctl !w-8 !h-8 !border-0" aria-label="Clear search" onClick={() => setQLocal("")}><Close width={16} height={16} /></button>}
          </div>
          <p className="text-fg-2 text-sm"><span className="mono text-fg">{meta?.stats.destinations ?? "…"}</span> destinations in <span className="mono text-fg">{meta?.countries.length ?? "…"}</span> countries</p>
        </div>
      </header>

      {/* category navigation + toolbar stay together at the top while scrolling */}
      <div className="md:sticky top-[76px] z-[1200] bg-bg/92 backdrop-blur-md">
      <div className="wrap relative">
        <div ref={cats} onScroll={checkEdges} className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line" role="group" aria-label="Categories">
          {[{ name: "", n: meta?.stats.destinations ?? 0 }, ...catList].map(c => {
            const on = c.name ? tag === c.name : !tag && !tags;
            return (
              <button key={c.name || "all"} onClick={() => set("tag", c.name, { tags: "", group: "" })} aria-pressed={on}
                className={`group relative shrink-0 grid justify-items-center gap-1.5 px-4 pt-2.5 pb-3 min-w-[88px] cursor-pointer transition-colors ${on ? "text-fg" : "text-fg-2 hover:text-fg"}`}>
                <CategoryIcon name={c.name || "all"} width={22} height={22} strokeWidth={1.3} className="transition-transform duration-200 group-hover:-translate-y-0.5" />
                <span className="text-[12.5px] font-medium whitespace-nowrap">{c.name ? label(c.name) : "All"}</span>
                {on && <motion.span layoutId="cat-on" className="absolute left-3 right-3 bottom-0 h-[2px] bg-gold" transition={{ duration: .35, ease: EASE }} />}
              </button>
            );
          })}
        </div>
        {!edges.start && <button className="ctl absolute left-[calc(var(--pad)-12px)] top-1/2 -translate-y-1/2 z-10 shadow-[8px_0_16px_var(--color-bg)]" onClick={() => scrollCats(-1)} aria-label="More categories left"><ChevronLeft /></button>}
        {!edges.end && <button className="ctl absolute right-[calc(var(--pad)-12px)] top-1/2 -translate-y-1/2 z-10 shadow-[-8px_0_16px_var(--color-bg)]" onClick={() => scrollCats(1)} aria-label="More categories right"><ChevronRight /></button>}
      </div>

      {/* toolbar */}
      <div className="border-b border-line">
        <div className="wrap py-2.5 flex flex-wrap items-center gap-2.5">
          <AnimatePresence initial={false}>
            {[group && ["g", group, () => set("tags", "", { group: "" })], continent && ["c", continent, () => set("continent", "")], country && ["k", country, () => set("country", "")],
              minRating && ["r", `${minRating}+ stars`, () => set("minRating", "")], q && ["q", `“${q}”`, () => { setQLocal(""); set("q", ""); }]]
              .filter(Boolean).map(x => { const [k, l, fn] = x as [string, string, () => void]; return (
                <motion.button key={k} layout className="chip" aria-pressed="true" aria-label={`Remove filter ${l}`} onClick={fn}
                  initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .9 }} transition={{ duration: .22, ease: EASE }}>
                  {l} <Close width={13} height={13} />
                </motion.button>); })}
          </AnimatePresence>
          <select className="input !w-auto !h-9 !text-[13px]" aria-label="Region" value={continent} onChange={e => set("continent", e.target.value)}>
            <option value="">All regions</option>{meta?.continents.map(c => <option key={c}>{c}</option>)}
          </select>
          <select className="input !w-auto !h-9 !text-[13px]" aria-label="Country" value={country} onChange={e => set("country", e.target.value)}>
            <option value="">All countries</option>{meta?.countries.map(c => <option key={c.country} value={c.country}>{c.country} ({c.n})</option>)}
          </select>
          <select className="input !w-auto !h-9 !text-[13px]" aria-label="Minimum rating" value={minRating} onChange={e => set("minRating", e.target.value)}>
            <option value="">Any rating</option><option value="3">3 stars and up</option><option value="4">4 stars and up</option>
          </select>
          <select className="input !w-auto !h-9 !text-[13px]" aria-label="Sort by" value={sort} onChange={e => set("sort", e.target.value)}>
            <option value="popular">Most liked</option><option value="rating">Best rated</option><option value="newest">Newest</option><option value="name">Name A to Z</option>
          </select>
          {filtered && <button className="btn btn-quiet btn-sm !text-gold" onClick={() => { setQLocal(""); setSp({}, { replace: true }); }}>Clear filters</button>}
          <div className="flex-1" />
          <span className="mono text-sm text-fg-2" aria-live="polite">{items.length} shown</span>
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === "grid"} onClick={() => setView("grid")}><Grid width={15} height={15} /> Grid</button>
            <button aria-pressed={view === "map"} onClick={() => setView("map")}><MapIcon width={15} height={15} /> Map</button>
          </div>
        </div>
      </div>
      </div>

      <section className="wrap pt-8 pb-28 min-h-[100svh]">
        {loading ? (
          <div className="grid gap-6 grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1800px]:grid-cols-5">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/5] rounded-xl bg-surface animate-pulse" />)}
          </div>
        ) : view === "grid" ? (
          items.length ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={shownKey} className="grid gap-6 grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1800px]:grid-cols-5"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .16, ease: EASE } }} transition={{ duration: .3, ease: EASE }}>
                {items.map((d, i) => <DestCard key={d.id} d={d} onChange={load} toast={toast} i={i} />)}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="py-24 text-center grid gap-5 justify-items-center">
              <p className="display text-4xl">Nothing matches yet.</p>
              <p className="text-fg-2">Try another category or clear the filters.</p>
              <button className="btn" onClick={() => { setQLocal(""); setSp({}, { replace: true }); }}>Clear all filters</button>
            </div>
          )
        ) : (
          <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
            <MapView points={points} height="70vh" onPick={pick} />
            <aside className="panel overflow-hidden h-fit" aria-live="polite">
              {picked ? (
                <div className="rise">
                  <div className="aspect-[4/3] relative"><Img src={thumb(picked.image)} className="absolute inset-0 w-full h-full" /></div>
                  <div className="p-6 grid gap-3">
                    <h3 className="display text-4xl">{picked.name}</h3>
                    <p className="text-sm text-fg-2 flex items-center gap-1.5"><Pin width={14} height={14} /> {picked.country}{picked.region ? `, ${picked.region}` : ""}</p>
                    <Rating value={picked.avg} count={picked.reviews} />
                    <p className="text-sm text-fg-2">{picked.description}</p>
                    <Link className="btn btn-gold" to={`/destination/${picked.id}`}>Open destination</Link>
                    <p className="meta">Hash table lookup · {picked.ms} ms</p>
                  </div>
                </div>
              ) : <p className="p-6 text-sm text-fg-2">Select a point on the map to preview a place.</p>}
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
