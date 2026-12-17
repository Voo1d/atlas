import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { api, thumb, type Collection, type Dest } from "../api";
import { useAuth } from "../auth";
import { CountUp, DestCard, EASE, Img, MapView, Reveal, useToast } from "../components";
import { ArrowLeft, Check, Edit, Folder, Plus, Trash } from "../icons";

type Tab = "saved" | "collections" | "visited";

/** Up to four photos composed as one collection cover. */
export function Cover({ urls }: { urls: string[] }) {
  const u = urls.slice(0, 4);
  if (!u.length) return <div className="absolute inset-0 grid place-items-center bg-raised text-fg-3"><Folder width={32} height={32} /></div>;
  const layout = u.length === 1 ? "grid-cols-1" : u.length === 2 ? "grid-cols-2" : "grid-cols-2 grid-rows-2";
  return (
    <div className={`absolute inset-0 grid gap-0.5 ${layout}`}>
      {u.map((x, i) => <Img key={i} src={thumb(x)} className={`w-full h-full ${u.length === 3 && i === 0 ? "row-span-2" : ""}`} sizes="300px" alt="" />)}
    </div>
  );
}

/** Small menu on a saved card for putting it into collections. */
function AddTo({ d, collections, onChange }: { d: Dest; collections: Collection[]; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, []);
  const toggle = async (c: Collection) => { await api(`/collections/${c.id}/items`, { body: { destination_id: d.id } }); onChange(); };
  return (
    <div ref={ref} className={`relative ${open ? "z-40" : ""}`}>
      <button className="btn btn-sm btn-quiet w-full justify-start" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><Folder width={15} height={15} /> Add to collection</button>
      <AnimatePresence>
        {open && (
          <motion.div className="menu !left-0 !right-auto !top-auto bottom-[calc(100%+6px)] z-30" role="menu" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: .18 }}>
            {!collections.length && <p className="px-3 py-2 text-sm text-fg-3">Create a collection first.</p>}
            {collections.map(c => {
              const on = c.items.includes(d.id);
              return <button key={c.id} role="menuitemcheckbox" aria-checked={on} onClick={() => toggle(c)}><span className={`w-4 h-4 grid place-items-center rounded border ${on ? "bg-gold border-gold text-[#17140d]" : "border-line-2"}`}>{on && <Check width={12} height={12} />}</span>{c.name}</button>;
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Saved() {
  const { user } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get("tab") as Tab) || "saved";
  const [saved, setSaved] = useState<Dest[]>([]);
  const [visited, setVisited] = useState<Dest[]>([]);
  const [mine, setMine] = useState<Dest[]>([]);
  const [cols, setCols] = useState<Collection[]>([]);
  const [all, setAll] = useState<Dest[]>([]);
  const [openCol, setOpenCol] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
  const { toast, el } = useToast();

  const load = useCallback(async () => {
    const [a, v, b, c, l] = await Promise.all([api("/me/saved"), api("/me/visited"), api("/me/submissions"), api("/me/collections"), api("/destinations")]);
    setSaved(a); setVisited(v); setMine(b); setCols(c); setAll(l);
  }, []);
  useEffect(() => { if (user) load().catch(e => toast(e.message, false)); }, [user, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const countries = useMemo(() => new Set(visited.map(d => d.country)).size, [visited]);
  if (!user) return <Navigate to="/login" />;

  const setTab = (t: Tab) => { setOpenCol(null); setSp(t === "saved" ? {} : { tab: t }, { replace: true }); };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try { await api("/collections", { body: { name: newName } }); setNewName(""); toast("Collection created"); load(); }
    catch (e: any) { toast(e.message, false); }
  };
  const rename = async (e: React.FormEvent) => {
    e.preventDefault(); if (!renaming) return;
    try { await api(`/collections/${renaming.id}`, { method: "PATCH", body: { name: renaming.name } }); setRenaming(null); load(); }
    catch (e: any) { toast(e.message, false); }
  };
  const remove = async (c: Collection) => {
    if (!confirm(`Delete the collection "${c.name}"? The places stay saved.`)) return;
    await api(`/collections/${c.id}`, { method: "DELETE" }); setOpenCol(null); load();
  };
  const col = cols.find(c => c.id === openCol);
  const colPlaces = col ? col.items.map(id => all.find(d => d.id === id)).filter(Boolean) as Dest[] : [];
  const grid = "grid gap-6 grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <div className="wrap pt-16 pb-28">
      {el}
      <Reveal className="grid gap-4 mb-12">
        <span className="eyebrow eyebrow-gold">{user.name}</span>
        <h1 className="display text-[clamp(56px,8vw,120px)]">Your world.</h1>
      </Reveal>

      <div className="grid grid-cols-2 md:grid-cols-4 border-y border-line mb-14">
        {([[saved.length, "Saved"], [visited.length, "Visited"], [countries, "Countries explored"], [cols.length, "Collections"]] as [number, string][]).map(([n, l], k) => (
          <div key={l} className={`py-8 px-2 md:px-8 ${k ? "md:border-l" : ""} ${k % 2 ? "border-l" : ""} ${k > 1 ? "border-t md:border-t-0" : ""} border-line`}>
            <CountUp to={n} className="mono block text-[44px] leading-none" /><span className="eyebrow block mt-3">{l}</span>
          </div>
        ))}
      </div>

      <div className="tabs mb-10" role="tablist">
        {([["saved", "All saved"], ["collections", "Collections"], ["visited", "Visited"]] as [Tab, string][]).map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{l}</button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab + (openCol ?? "")} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .35, ease: EASE }}>
          {tab === "saved" && (
            saved.length === 0 ? <Empty text="Nothing saved yet. Use the bookmark on any photograph to keep a place here." to="/explore" cta="Explore places" /> : (
              <div className={grid}>
                {saved.map((d, i) => (
                  <div key={d.id} className="grid gap-2">
                    <DestCard d={d} onChange={load} toast={toast} i={i} />
                    <AddTo d={d} collections={cols} onChange={load} />
                  </div>
                ))}
              </div>
            )
          )}

          {tab === "collections" && !col && (
            <div className="grid gap-10">
              <form onSubmit={create} className="flex flex-wrap gap-3 max-w-xl">
                <input className="input flex-1 min-w-[220px]" placeholder="Name a new collection, e.g. Iceland 2027" aria-label="New collection name" value={newName} onChange={e => setNewName(e.target.value)} maxLength={80} />
                <button className="btn btn-gold" disabled={!newName.trim()}><Plus width={16} height={16} /> Create collection</button>
              </form>
              {cols.length === 0 ? <Empty text="No collections yet. Create one, then add saved places to it from the All saved tab." /> : (
                <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {cols.map((c, i) => (
                    <motion.div key={c.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, ease: EASE, delay: i * .07 }} className="grid gap-3">
                      <button onClick={() => setOpenCol(c.id)} className="group photo aspect-square text-left cursor-pointer">
                        <Cover urls={c.covers} /><div className="scrim" />
                        <div className="absolute inset-x-0 bottom-0 p-5"><h3 className="serif text-3xl">{c.name}</h3><p className="mono text-sm text-fg/70">{c.items.length} places</p></div>
                      </button>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "collections" && col && (
            <div className="grid gap-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <button className="btn btn-quiet" onClick={() => setOpenCol(null)}><ArrowLeft width={16} height={16} /> All collections</button>
                <div className="flex gap-2">
                  <button className="btn btn-sm" onClick={() => setRenaming({ id: col.id, name: col.name })}><Edit width={15} height={15} /> Rename</button>
                  <button className="btn btn-sm btn-danger" onClick={() => remove(col)}><Trash width={15} height={15} /> Delete</button>
                </div>
              </div>
              {renaming ? (
                <form onSubmit={rename} className="flex gap-3 max-w-xl"><input className="input" autoFocus value={renaming.name} onChange={e => setRenaming({ ...renaming, name: e.target.value })} aria-label="Collection name" maxLength={80} /><button className="btn btn-gold">Save</button><button type="button" className="btn btn-quiet" onClick={() => setRenaming(null)}>Cancel</button></form>
              ) : <h2 className="display text-6xl">{col.name}</h2>}
              {colPlaces.length === 0 ? <Empty text="This collection is empty. Add places from the All saved tab." /> : (
                <div className={grid}>{colPlaces.map((d, i) => <DestCard key={d.id} d={d} onChange={load} toast={toast} i={i} />)}</div>
              )}
            </div>
          )}

          {tab === "visited" && (
            visited.length === 0 ? <Empty text="No visited places yet. Open a destination and press “I've been here”." to="/explore" cta="Find a place" /> : (
              <div className="grid gap-12">
                <div className="grid gap-4">
                  <div className="flex items-end justify-between gap-4"><h2 className="serif text-4xl">Your exploration map</h2><span className="meta">{visited.length} places · {countries} countries</span></div>
                  <MapView points={visited.map(d => ({ id: d.id, name: d.name, lat: d.lat, lon: d.lon, sub: d.country }))} height={460} highlight={visited.map(d => d.id)} />
                </div>
                <div className={grid}>{visited.map((d, i) => <DestCard key={d.id} d={d} onChange={load} toast={toast} i={i} />)}</div>
              </div>
            )
          )}
        </motion.div>
      </AnimatePresence>

      <section className="mt-24 grid gap-6">
        <div className="flex items-end justify-between gap-4"><h2 className="serif text-4xl">Your suggestions</h2><Link to="/suggest" className="btn btn-sm"><Plus width={15} height={15} /> Suggest a place</Link></div>
        {mine.length === 0 ? <p className="text-fg-2">You have not suggested a place yet.</p> : (
          <ul className="border-t border-line">
            {mine.map(d => (
              <li key={d.id}>
                <Link to={`/destination/${d.id}`} className="flex items-center gap-5 py-4 border-b border-line hover:bg-surface/60 transition-colors">
                  <span className="w-20 aspect-[4/3] rounded-md overflow-hidden shrink-0"><Img src={d.image} className="w-full h-full" sizes="80px" /></span>
                  <span className="flex-1 min-w-0"><span className="serif text-2xl block truncate">{d.name}</span><span className="text-sm text-fg-2">{d.country}</span></span>
                  <span className={`status status-${d.status}`}>{d.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Empty({ text, to, cta }: { text: string; to?: string; cta?: string }) {
  return (
    <div className="py-20 grid gap-5 justify-items-center text-center border border-dashed border-line rounded-xl">
      <p className="text-fg-2 max-w-md">{text}</p>
      {to && <Link to={to} className="btn btn-gold">{cta}</Link>}
    </div>
  );
}
