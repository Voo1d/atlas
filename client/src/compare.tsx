import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { thumb } from "./api";
import { Close, Layers } from "./icons";
import { DUR, EASE } from "./motion";

/** A destination as the comparison tray needs it. */
export interface CmpItem { id: number; name: string; country: string; image: string | null }
interface Ctx { items: CmpItem[]; has: (id: number) => boolean; toggle: (d: CmpItem) => void; remove: (id: number) => void; clear: () => void; full: boolean }

export const MAX_COMPARE = 3;
const CompareCtx = createContext<Ctx>(null!);
export const useCompare = () => useContext(CompareCtx);

/** Selection survives reloads (sessionStorage) so a user can browse and come back to the tray. */
export function CompareProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CmpItem[]>(() => {
    try { return JSON.parse(sessionStorage.getItem("atlas_compare") ?? "[]"); } catch { return []; }
  });
  useEffect(() => { sessionStorage.setItem("atlas_compare", JSON.stringify(items)); }, [items]);
  const has = (id: number) => items.some(x => x.id === id);
  const toggle = (d: CmpItem) => setItems(cur => (cur.some(x => x.id === d.id) ? cur.filter(x => x.id !== d.id)
    : cur.length >= MAX_COMPARE ? cur : [...cur, { id: d.id, name: d.name, country: d.country, image: d.image }]));
  return (
    <CompareCtx.Provider value={{ items, has, toggle, remove: id => setItems(c => c.filter(x => x.id !== id)), clear: () => setItems([]), full: items.length >= MAX_COMPARE }}>
      {children}
    </CompareCtx.Provider>
  );
}

/** Small toggle shown on cards and destination pages. */
export function CompareButton({ d, className = "icon-btn" }: { d: CmpItem; className?: string }) {
  const c = useCompare();
  const on = c.has(d.id);
  const blocked = !on && c.full;
  return (
    <button className={`${className} cmp`} aria-pressed={on} disabled={blocked}
      aria-label={on ? `Remove ${d.name} from comparison` : blocked ? `Comparison is full (${MAX_COMPARE} places)` : `Compare ${d.name}`}
      title={blocked ? `You can compare up to ${MAX_COMPARE} places` : on ? "Remove from comparison" : "Add to comparison"}
      onClick={e => { e.preventDefault(); e.stopPropagation(); c.toggle(d); }}>
      <Layers width={16} height={16} />
    </button>
  );
}

/** Floating tray at the bottom of the screen while places are selected. */
export function CompareTray() {
  const { items, remove, clear } = useCompare();
  const { pathname } = useLocation();
  const hidden = pathname === "/compare" || pathname === "/globe";
  return (
    <AnimatePresence>
      {items.length > 0 && !hidden && (
        <motion.div role="region" aria-label="Comparison tray"
          className="fixed z-[1600] left-1/2 bottom-5 -translate-x-1/2 w-[min(640px,calc(100vw-24px))] rounded-xl bg-surface/95 backdrop-blur-md border border-line-2 shadow-[0_24px_60px_rgb(0_0_0/.55)] p-3 flex items-center gap-3"
          initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: DUR.sidebar, ease: EASE }}>
          <span className="mono text-xs text-fg-2 pl-2 shrink-0">{items.length} / {MAX_COMPARE}</span>
          <ul className="flex-1 flex gap-2 min-w-0">
            <AnimatePresence initial={false}>
              {items.map(d => (
                <motion.li key={d.id} layout initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .9 }} transition={{ duration: DUR.icon }}
                  className="relative w-[72px] sm:w-[120px] h-12 rounded-md overflow-hidden bg-raised shrink-0">
                  {d.image && <img src={thumb(d.image)!} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <span className="absolute left-2 bottom-1 right-6 text-[11px] font-semibold truncate">{d.name}</span>
                  <button className="absolute right-1 top-1 w-5 h-5 grid place-items-center rounded bg-black/60 hover:bg-black/90 cursor-pointer" onClick={() => remove(d.id)} aria-label={`Remove ${d.name}`}>
                    <Close width={12} height={12} />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <button className="btn btn-quiet btn-sm shrink-0 max-sm:hidden" onClick={clear}>Clear</button>
          {items.length >= 2
            ? <Link to={`/compare?ids=${items.map(x => x.id).join(",")}`} className="btn btn-gold btn-sm shrink-0">Compare</Link>
            : <span className="text-xs text-fg-2 shrink-0 pr-2">Pick one more</span>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
