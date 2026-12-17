import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import L from "leaflet";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { api, label, thumb, type Dest } from "./api";
import { useAuth } from "./auth";
import { ArrowUpRight, Bookmark, Flag, Heart, Image as ImageIcon, Search, Star } from "./icons";

import { EASE, TextReveal } from "./motion";
import { CompareButton } from "./compare";
export { EASE };

/** Responsive photo: 640 px for small slots, 1600 px for large ones; quiet fallback if it fails. */
export function Img({ src, className = "", eager = false, sizes = "(max-width: 768px) 100vw, 33vw", alt = "", full = false }: {
  src?: string | null; seed?: number; className?: string; eager?: boolean; sizes?: string; alt?: string; full?: boolean;
}) {
  const [bad, setBad] = useState(!src);
  useEffect(() => setBad(!src), [src]);
  if (bad) {
    return (
      <div className={`grid place-items-center bg-raised text-fg-3 ${className}`} role="img" aria-label="Photo unavailable">
        <ImageIcon width={28} height={28} />
      </div>
    );
  }
  const small = thumb(src);
  const srcSet = small && small !== src ? `${small} 640w, ${src} 1600w` : undefined;
  return (
    <img src={full || !small ? src! : small} srcSet={srcSet} sizes={srcSet ? sizes : undefined}
      loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setBad(true)} className={`object-cover ${className}`} alt={alt} />
  );
}

export function Rating({ value, count, className = "" }: { value: number; count?: number; className?: string }) {
  if (!count) return <span className={`text-sm text-fg-3 ${className}`}>No reviews yet</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm ${className}`} aria-label={`${value.toFixed(1)} out of 5, ${count} reviews`}>
      <Star width={14} height={14} filled className="text-gold" />
      <span className="mono">{value.toFixed(1)}</span>
      <span className="opacity-60">({count})</span>
    </span>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} width={size} height={size} filled strokeWidth={0} className={value >= i - 0.5 ? "text-gold" : "text-line-2"} />
      ))}
    </span>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 3400); return () => clearTimeout(t); } }, [msg]);
  const el = msg && (
    <div role="status" className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[3000] rise h-12 px-6 inline-flex items-center rounded-lg text-sm font-semibold shadow-[0_16px_40px_rgb(0_0_0/.5)]
      ${msg.ok ? "bg-fg text-bg" : "bg-bad text-[#1a0806]"}`}>{msg.text}</div>
  );
  return { toast: (text: string, ok = true) => setMsg({ text, ok }), el };
}

type Kind = "like" | "favorite" | "visit";
export function useToggle(d: { id: number }, onChange: () => void, toast: (t: string, ok?: boolean) => void) {
  const { user } = useAuth();
  const nav = useNavigate();
  return async (kind: Kind) => {
    if (!user) return nav("/login");
    try { await api(`/destinations/${d.id}/${kind}`, { method: "POST", body: {} }); onChange(); }
    catch (e: any) { toast(e.message, false); }
  };
}

/** Compact like and save controls for photo cards. */
export function PhotoActions({ d, onChange, toast }: { d: Dest; onChange: () => void; toast: (t: string, ok?: boolean) => void }) {
  const act = useToggle(d, onChange, toast);
  return (
    <div className="flex gap-1.5">
      <button className="icon-btn" aria-pressed={!!d.liked} aria-label={d.liked ? "Remove like" : "Like"} onClick={e => { e.preventDefault(); act("like"); }}><Heart width={16} height={16} filled={d.liked} /></button>
      <button className="icon-btn save" aria-pressed={!!d.saved} aria-label={d.saved ? "Remove from saved" : "Save"} onClick={e => { e.preventDefault(); act("favorite"); }}><Bookmark width={16} height={16} filled={d.saved} /></button>
    </div>
  );
}

/** Labelled like / save / visited buttons for the destination page. */
export function ActionButtons({ d, onChange, toast }: { d: Dest; onChange: () => void; toast: (t: string, ok?: boolean) => void }) {
  const act = useToggle(d, onChange, toast);
  return (
    <div className="flex gap-2 flex-wrap">
      <button className={`btn btn-sm ${d.liked ? "!text-heart" : ""}`} aria-pressed={!!d.liked} onClick={() => act("like")}>
        <Heart width={16} height={16} filled={d.liked} /> {d.liked ? "Liked" : "Like"} <span className="mono opacity-60">{d.likes}</span>
      </button>
      <button className={`btn btn-sm ${d.saved ? "btn-gold" : ""}`} aria-pressed={!!d.saved} onClick={() => act("favorite")}>
        <Bookmark width={16} height={16} filled={d.saved} /> {d.saved ? "Saved" : "Save"}
      </button>
      <button className={`btn btn-sm ${d.visited ? "btn-gold" : ""}`} aria-pressed={!!d.visited} onClick={() => act("visit")}>
        <Flag width={16} height={16} filled={d.visited} /> {d.visited ? "Visited" : "I've been here"}
      </button>
    </div>
  );
}

/** Explore card: 4:5 photograph, category top-left, compact actions top-right, name and facts at the bottom. */
export function DestCard({ d, onChange, toast, i = 0, sizes }: { d: Dest; onChange: () => void; toast: (t: string, ok?: boolean) => void; i?: number; sizes?: string }) {
  return (
    <motion.article initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -5% 0px" }} exit={{ opacity: 0, scale: .97 }}
      transition={{ duration: .55, ease: EASE, delay: Math.min(i % 4, 3) * 0.07 }} className="dcard">
      <Img src={d.image} className="absolute inset-0 w-full h-full" sizes={sizes ?? "(max-width: 640px) 100vw, (max-width: 1280px) 33vw, 22vw"} alt="" />
      <div className="scrim" />
      <Link to={`/destination/${d.id}`} className="absolute inset-0 z-10" aria-label={`Open ${d.name}`} />
      {d.category && <span className="catlabel absolute top-3 left-3 z-20 pointer-events-none">{label(d.category)}</span>}
      <div className="absolute top-3 right-3 z-20 flex gap-1.5"><CompareButton d={d} className="icon-btn cmp-reveal" /><PhotoActions d={d} onChange={onChange} toast={toast} /></div>
      <div className="absolute inset-x-0 bottom-0 p-5 z-20 pointer-events-none">
        <div className="flex items-end justify-between gap-3">
          <h3 className={`serif leading-[1.04] text-fg line-clamp-2 [overflow-wrap:anywhere] ${d.name.length > 22 ? "text-[23px]" : "text-[28px]"}`}>{d.name}</h3>
          <span className="view shrink-0 grid place-items-center w-9 h-9 rounded-md bg-gold text-[#17140d]" aria-hidden><ArrowUpRight width={16} height={16} /></span>
        </div>
        <div className="mt-2 flex items-center gap-3 text-[13px] text-fg/75">
          <span className="truncate">{d.country}</span>
          {d.reviews > 0 && <><span className="opacity-40">·</span><span className="inline-flex items-center gap-1 shrink-0"><Star width={12} height={12} filled className="text-gold" /><span className="mono text-fg">{d.avg.toFixed(1)}</span><span className="text-[11px] opacity-60">({d.reviews})</span></span></>}
        </div>
      </div>
    </motion.article>
  );
}

/** Fades and rises into view once. */
export function Reveal({ children, delay = 0, y = 28, className = "", as = "div" }: { children: ReactNode; delay?: number; y?: number; className?: string; as?: "div" | "section" | "li" }) {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M className={className} initial={reduce ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }} transition={{ duration: .8, ease: EASE, delay }}>
      {children}
    </M>
  );
}

/** Counts up once when it enters the viewport. */
export function CountUp({ to, className = "" }: { to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!seen || !ref.current) return;
    if (reduce) { ref.current.textContent = to.toLocaleString("en-US"); return; }
    const c = animate(0, to, { duration: 1.6, ease: EASE, onUpdate: v => { if (ref.current) ref.current.textContent = Math.round(v).toLocaleString("en-US"); } });
    return () => c.stop();
  }, [seen, to, reduce]);
  return <span ref={ref} className={className}>0</span>;
}

export function SectionHead({ index, label: lbl, title, children }: { index?: string; label: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-8 mb-12 md:mb-16">
      <div className="grid gap-5 max-w-3xl">
        <Reveal y={10}><span className="eyebrow eyebrow-gold">{index ? `${index} / ` : ""}{lbl}</span></Reveal>
        <TextReveal lines={[title]} className="display text-[clamp(44px,6vw,84px)]" delay={.08} />
      </div>
      {children}
    </div>
  );
}

export interface MapPoint { id: number; name: string; lat: number; lon: number; sub?: string }

export function MapView({ points, height = 420, onPick, fit = true, highlight, zoom = 5, className = "", onMapClick, keepView = false }: {
  points: MapPoint[]; height?: number | string; onPick?: (id: number) => void; fit?: boolean; highlight?: number[]; zoom?: number; className?: string;
  onMapClick?: (lat: number, lon: number) => void; keepView?: boolean;
}) {
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    map.current = L.map(el.current!, { worldCopyJump: true, zoomControl: true, attributionControl: true }).setView([30, 20], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors", maxZoom: 18, className: "dark-tiles" }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    map.current.on("click", e => clickRef.current?.(e.latlng.lat, L.Util.wrapNum(e.latlng.lng, [-180, 180], true)));
    return () => { map.current?.remove(); };
  }, []);

  useEffect(() => {
    const g = layer.current!;
    g.clearLayers();
    const hl = new Set(highlight ?? []);
    const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]!));
    points.forEach(p => {
      const on = hl.has(p.id);
      const m = L.circleMarker([p.lat, p.lon], { radius: on ? 8 : 5, color: "#0C100E", weight: 2, fillColor: on ? "#DDB77B" : "#F0EFE6", fillOpacity: 1 }).addTo(g);
      m.bindPopup(`<b>${esc(p.name)}</b>${p.sub ? `<br/><span style="color:#A5AA9F">${esc(p.sub)}</span>` : ""}<br/><a href="/destination/${p.id}">Open place</a>`);
      if (onPick) m.on("click", () => onPick(p.id));
    });
    if (fit && points.length > 1) map.current!.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lon] as [number, number])), { padding: [40, 40], maxZoom: 6 });
    else if (points.length === 1 && !keepView) map.current!.setView([points[0].lat, points[0].lon], zoom);
    setTimeout(() => map.current?.invalidateSize(), 60);
  }, [points, highlight, fit, onPick, zoom, keepView]);

  return <div ref={el} style={{ height }} className={`w-full ${className}`} role="region" aria-label="Map" />;
}

/** Search with Trie-powered suggestions (server: GET /search/suggest). */
export function SearchBox({ size = "md", placeholder = "Search places or countries", autoFocus = false, onDone }: { size?: "md" | "lg"; placeholder?: string; autoFocus?: boolean; onDone?: () => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ id: number; name: string; country: string }[]>([]);
  const [ms, setMs] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const nav = useNavigate();
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    const t = setTimeout(async () => {
      const r = await api(`/search/suggest?q=${encodeURIComponent(q)}`).catch(() => null);
      if (r) { setRes(r.results); setMs(r.ms); setActive(-1); }
    }, 110);
    return () => clearTimeout(t);
  }, [q]);
  const lg = size === "lg";
  const go = (id: number) => { setOpen(false); onDone?.(); nav(`/destination/${id}`); };
  return (
    <div className="relative w-full">
      <Search className={`absolute top-1/2 -translate-y-1/2 pointer-events-none z-10 text-fg-3 ${lg ? "left-5" : "left-4"}`} width={lg ? 20 : 16} height={lg ? 20 : 16} />
      <input className={`input ${lg ? "!h-16 !pl-14 !text-lg" : "!pl-11"}`} autoFocus={autoFocus}
        placeholder={placeholder} aria-label={placeholder} value={q} role="combobox" aria-expanded={open && res.length > 0} aria-autocomplete="list"
        onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => Math.min(a + 1, res.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => Math.max(a - 1, -1)); }
          if (e.key === "Enter") { if (active >= 0 && res[active]) go(res[active].id); else if (q.trim()) { setOpen(false); onDone?.(); nav(`/explore?q=${encodeURIComponent(q)}`); } }
          if (e.key === "Escape") setOpen(false);
        }} />
      {open && res.length > 0 && (
        <div className="absolute z-[1500] mt-2 w-full rounded-lg bg-surface border border-line p-1.5 shadow-[0_16px_40px_rgb(0_0_0/.5)] rise" role="listbox">
          {res.map((r, i) => (
            <button key={r.id} role="option" aria-selected={i === active} onMouseDown={() => go(r.id)}
              className={`w-full text-left px-3 h-10 rounded-md text-sm flex items-center justify-between gap-3 cursor-pointer ${i === active ? "bg-raised" : "hover:bg-raised"}`}>
              <span className="font-medium truncate">{r.name}</span><span className="text-fg-3 shrink-0">{r.country}</span>
            </button>
          ))}
          <div className="px-3 pt-2 pb-1 meta">Trie prefix lookup · {ms} ms</div>
        </div>
      )}
    </div>
  );
}
