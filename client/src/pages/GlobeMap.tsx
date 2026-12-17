import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { AnimatePresence, motion } from "motion/react";
import { api, fmtCoord, label, thumb, type Dest } from "../api";
import { useAuth } from "../auth";
import { EASE, Img, Rating, useToast, useToggle } from "../components";
import { ArrowUpRight, Bookmark, ChevronLeft, ChevronRight, Close, Expand, Flag, Globe as GlobeIcon, Minus, Moon, Plus, Reset, Search, Shuffle, Sun } from "../icons";
import { DUR, Graticule, Topo } from "../motion";
import { JourneyPicker, JourneyPlayer, type Journey } from "./Journey";

const FAR_WIDE = 2.05;   // whole planet on a landscape screen
// On a portrait screen the planet must fit the width, so the camera moves further away.
const farFor = () => (typeof window !== "undefined" && window.innerWidth < window.innerHeight ? FAR_WIDE * Math.min(2, window.innerHeight / window.innerWidth * 0.85) : FAR_WIDE);
const NEAR = 0.42;  // selected place

/** Muted marker colours by landscape family; the selected marker is always gold. */
const FAMILIES: { key: string; name: string; color: string; tags: string[] }[] = [
  { key: "mountain", name: "Mountains and volcanoes", color: "#C3D0BD", tags: ["mountain", "volcano", "trek", "glacier"] },
  { key: "water", name: "Lakes, rivers and falls", color: "#9CC3D6", tags: ["lake", "waterfall", "river", "fjord", "wetland"] },
  { key: "coast", name: "Coasts and islands", color: "#E2CFAE", tags: ["coast", "island", "reef", "cliff"] },
  { key: "forest", name: "Forests and wildlife", color: "#8FC09E", tags: ["forest", "rainforest", "wildlife", "savanna"] },
  { key: "desert", name: "Deserts and canyons", color: "#D9A47C", tags: ["desert", "canyon", "salt-flat", "geology"] },
];
const familyOf = (category?: string | null) => FAMILIES.find(f => category && f.tags.includes(category)) ?? null;

/** Cluster cell size in degrees for each zoom band; 0 = show every marker. */
const CELL = [0, 5, 9, 15];
const bandOf = (alt: number) => (alt < 0.55 ? 0 : alt < 1.0 ? 1 : alt < 1.7 ? 2 : 3);

type Picked = Dest & { ms?: number };
type Marker = { kind: "pin"; d: Dest; lat: number; lon: number; i: number } | { kind: "cluster"; ids: number[]; lat: number; lon: number; i: number; key: string };

/** Groups nearby places into one marker per grid cell (the selected place always keeps its own pin). */
function clusterize(list: Dest[], cell: number, keep?: number): Marker[] {
  if (!cell) return list.map((d, i) => ({ kind: "pin", d, lat: d.lat, lon: d.lon, i }));
  const cells = new Map<string, Dest[]>();
  const out: Marker[] = [];
  list.forEach(d => {
    if (d.id === keep) { out.push({ kind: "pin", d, lat: d.lat, lon: d.lon, i: out.length }); return; }
    const k = `${Math.floor(d.lat / cell)}:${Math.floor(d.lon / cell)}`;
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(d);
  });
  cells.forEach((g, key) => {
    if (g.length === 1) out.push({ kind: "pin", d: g[0], lat: g[0].lat, lon: g[0].lon, i: out.length });
    else out.push({ kind: "cluster", key, ids: g.map(x => x.id), lat: g.reduce((s, x) => s + x.lat, 0) / g.length, lon: g.reduce((s, x) => s + x.lon, 0) / g.length, i: out.length });
  });
  return out;
}

export default function GlobeMap() {
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [items, setItems] = useState<Dest[]>([]);
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Picked | null>(null);
  const [q, setQ] = useState("");
  const [sug, setSug] = useState<{ id: number; name: string; country: string }[]>([]);
  const [country, setCountry] = useState("");
  const [family, setFamily] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);
  const [onlyVisited, setOnlyVisited] = useState(false);
  const [night, setNight] = useState(false);
  const [dim, setDim] = useState(false); // day/night cross-fade
  const [sheet, setSheet] = useState(false); // mobile filters
  const [collapsed, setCollapsed] = useState(false);
  const [explorer, setExplorer] = useState(false);
  const [spin, setSpin] = useState(true);
  const [band, setBand] = useState(3);
  const [hover, setHover] = useState<{ d: Dest; x: number; y: number } | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [picker, setPicker] = useState(false);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [stopIdx, setStopIdx] = useState(0);
  const { toast, el } = useToast();
  const resume = useRef<number | undefined>(undefined);
  const spinRef = useRef(true);
  spinRef.current = spin && !journey;
  const firstPins = useRef(true);

  const load = useCallback(() => api<Dest[]>("/destinations?sort=popular").then(setItems), []);
  useEffect(() => { load().catch(e => toast(e.message, false)); }, [load]);
  useEffect(() => { api<Journey[]>("/journeys").then(setJourneys).catch(() => {}); }, []);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    if (stage.current) ro.observe(stage.current);
    return () => ro.disconnect();
  }, []);

  const rotate = (on: boolean) => { const c = globe.current?.controls(); if (c) { c.autoRotate = on && spinRef.current; c.autoRotateSpeed = 0.3; } };
  useEffect(() => { rotate(spin && !sel && !journey); }, [spin]); // eslint-disable-line react-hooks/exhaustive-deps

  const onReady = () => {
    const g = globe.current;
    if (!g) { window.setTimeout(onReady, 50); return; }
    const c = g.controls();
    c.enableDamping = true; c.dampingFactor = 0.08; c.minDistance = 115; c.maxDistance = 600;
    g.pointOfView({ lat: 25, lng: 40, altitude: 3.6 }, 0);
    g.pointOfView({ lat: 25, lng: 40, altitude: farFor() }, 1800);
    rotate(true);
    // clusters follow the zoom level; only a change of band rebuilds markers
    c.addEventListener("change", () => { const b = bandOf(g.pointOfView().altitude); setBand(cur => (cur === b ? cur : b)); });
    setTimeout(() => setReady(true), 250);
    if (import.meta.env.DEV) (window as unknown as { __atlasGlobe: GlobeMethods }).__atlasGlobe = g; // debugging only
  };

  const select = useCallback(async (d: Dest) => {
    window.clearTimeout(resume.current);
    rotate(false); setHover(null);
    globe.current?.pointOfView({ lat: d.lat, lng: d.lon, altitude: NEAR }, 1500);
    setSel(d); setQ(""); setSug([]); setSheet(false);
    const quick = await api<Dest & { ms: number }>(`/quick/${d.id}`).catch(() => null);
    if (quick) setSel(cur => (cur?.id === d.id ? { ...cur, ms: quick.ms } : cur));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const selectRef = useRef(select);
  selectRef.current = select;
  const itemsRef = useRef<Dest[]>([]);
  itemsRef.current = items;
  const selRef = useRef<Picked | null>(null);
  selRef.current = sel;

  /** In a dense cluster the hit areas overlap: pick the visible marker whose dot is closest to the cursor. */
  const nearest = (x: number, y: number): Dest | undefined => {
    let best: { id: number; dist: number } | null = null;
    document.querySelectorAll<HTMLElement>(".gm-pin-wrap:not(.is-hidden) .gm-pin").forEach(b => {
      const r = b.getBoundingClientRect();
      const dist = Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y);
      if (dist < 14 && (!best || dist < best.dist)) best = { id: Number(b.dataset.id), dist };
    });
    const hit = best as { id: number; dist: number } | null;
    return hit ? itemsRef.current.find(it => it.id === hit.id) : undefined;
  };
  const hoverRef = useRef((d: Dest | null, el?: HTMLElement) => {
    if (d && el) { const r = el.getBoundingClientRect(); setHover({ d, x: r.x + r.width / 2, y: r.y }); } else setHover(null);
    if (selRef.current) return;
    window.clearTimeout(resume.current);
    if (d) rotate(false); else resume.current = window.setTimeout(() => rotate(true), 600);
  });

  const close = useCallback(() => {
    setSel(null);
    const pov = globe.current?.pointOfView();
    globe.current?.pointOfView({ lat: pov?.lat ?? 25, lng: pov?.lng ?? 40, altitude: farFor() }, 1300);
    resume.current = window.setTimeout(() => rotate(true), 1500);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const zoom = (f: number) => {
    const pov = globe.current?.pointOfView();
    if (pov) globe.current!.pointOfView({ ...pov, altitude: Math.min(4, Math.max(0.25, pov.altitude * f)) }, 500);
  };
  const reset = () => { setSel(null); globe.current?.pointOfView({ lat: 25, lng: 40, altitude: farFor() }, 1200); resume.current = window.setTimeout(() => rotate(true), 1300); };
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else root.current?.requestFullscreen?.(); };
  const toggleNight = () => { setDim(true); window.setTimeout(() => { setNight(n => !n); window.setTimeout(() => setDim(false), 120); }, 280); };

  const visibleList = useMemo(() => items.filter(d =>
    (!country || d.country === country) &&
    (!family || familyOf(d.category)?.key === family) &&
    (!onlySaved || d.saved) && (!onlyVisited || d.visited)), [items, country, family, onlySaved, onlyVisited]);
  const random = () => { const pool = visibleList.length ? visibleList : items; if (pool.length) select(pool[Math.floor(Math.random() * pool.length)]); };
  const filtersOn = !!(country || family || onlySaved || onlyVisited);
  const clearFilters = () => { setCountry(""); setFamily(""); setOnlySaved(false); setOnlyVisited(false); };

  const markers = useMemo(() => clusterize(journey ? [] : visibleList, CELL[band], sel?.id), [visibleList, band, sel?.id, journey]);
  useEffect(() => { if (markers.length) { const t = setTimeout(() => { firstPins.current = false; }, 1500); return () => clearTimeout(t); } }, [markers]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || journey) return;
      if (e.key === "Escape") { if (selRef.current) close(); else if (explorer) setExplorer(false); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [close, explorer, journey]);

  useEffect(() => {
    if (!sel) return;
    const fresh = items.find(x => x.id === sel.id);
    if (fresh && (fresh.saved !== sel.saved || fresh.likes !== sel.likes)) setSel(s => (s ? { ...s, ...fresh } : s));
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!q.trim()) { setSug([]); return; }
    const t = setTimeout(() => api(`/search/suggest?q=${encodeURIComponent(q)}`).then(r => setSug(r.results)).catch(() => {}), 100);
    return () => clearTimeout(t);
  }, [q]);

  // explorer mode and journeys hide the site navigation for maximum globe space
  useEffect(() => {
    document.documentElement.classList.toggle("globe-immersive", explorer || !!journey);
    return () => document.documentElement.classList.remove("globe-immersive");
  }, [explorer, journey]);

  const startJourney = useCallback((j: Journey) => {
    setPicker(false); setSel(null); setHover(null); setJourney(j); setStopIdx(0);
    const n = new URLSearchParams(sp); n.set("journey", j.key); setSp(n, { replace: true });
  }, [sp, setSp]);
  const exitJourney = useCallback(() => {
    setJourney(null);
    const n = new URLSearchParams(sp); n.delete("journey"); setSp(n, { replace: true });
    globe.current?.pointOfView({ lat: 25, lng: 40, altitude: farFor() }, 1500);
    resume.current = window.setTimeout(() => rotate(true), 1600);
  }, [sp, setSp]); // eslint-disable-line react-hooks/exhaustive-deps
  // deep link: /globe?journey=world
  const wanted = sp.get("journey");
  useEffect(() => {
    if (!ready || !wanted || journey || !journeys.length) return;
    const j = journeys.find(x => x.key === wanted);
    if (j) startJourney(j); else setPicker(true);
  }, [ready, wanted, journeys]); // eslint-disable-line react-hooks/exhaustive-deps

  const markerFor = useCallback((obj: object) => {
    const m = obj as Marker;
    const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]!));
    const outer = document.createElement("div");
    outer.className = "gm-pin-wrap";
    const delay = (firstPins.current ? 700 : 0) + Math.min(m.i, 60) * (firstPins.current ? 14 : 6);
    if (m.kind === "cluster") {
      outer.innerHTML = `<button class="gm-cluster" style="animation-delay:${delay}ms" aria-label="${m.ids.length} places here, zoom in">${m.ids.length}</button>`;
      const b = outer.querySelector("button")!;
      b.addEventListener("pointerdown", e => e.stopPropagation());
      b.addEventListener("click", e => {
        e.stopPropagation();
        const pov = globe.current?.pointOfView();
        rotate(false);
        globe.current?.pointOfView({ lat: m.lat, lng: m.lon, altitude: Math.max(0.42, (pov?.altitude ?? 2) * 0.42) }, 1100);
      });
      return outer;
    }
    const d = m.d;
    const color = familyOf(d.category)?.color ?? "#B5AFA4";
    outer.innerHTML = `<button class="gm-pin" data-id="${d.id}" style="--d:${delay - 700}ms;animation-delay:${delay}ms;--c:${color}" aria-label="${esc(d.name)}, ${esc(d.country)}">
        <span class="gm-pulse"></span><span class="gm-dot"></span>
        <span class="gm-label">${esc(d.name)}<small>${esc(d.country)}</small></span></button>`;
    const btn = outer.querySelector("button")!;
    if (selRef.current?.id === d.id) btn.classList.add("is-active");
    let down: { x: number; y: number } | null = null;
    btn.addEventListener("pointerdown", e => { e.stopPropagation(); down = { x: e.clientX, y: e.clientY }; });
    btn.addEventListener("pointerup", e => {
      e.stopPropagation();
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) selectRef.current(nearest(e.clientX, e.clientY) ?? d);
      down = null;
    });
    btn.addEventListener("click", e => { e.stopPropagation(); if (e.detail === 0) selectRef.current(d); });
    btn.addEventListener("pointerenter", () => hoverRef.current(d, btn));
    btn.addEventListener("pointerleave", () => hoverRef.current(null));
    btn.addEventListener("focus", () => hoverRef.current(d, btn));
    btn.addEventListener("blur", () => hoverRef.current(null));
    return outer;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.querySelectorAll(".gm-pin.is-active").forEach(n => n.classList.remove("is-active"));
    if (sel) document.querySelector(`.gm-pin[data-id="${sel.id}"]`)?.classList.add("is-active");
  }, [sel, markers]);
  const rings = useMemo(() => {
    if (journey) { const s = journey.stops[stopIdx]; return s ? [{ lat: s.lat, lon: s.lon }] : []; }
    return sel ? [{ lat: sel.lat, lon: sel.lon }] : [];
  }, [sel, journey, stopIdx]);
  // journey route: curved great-circle arcs between consecutive stops
  const arcs = useMemo(() => (journey ? journey.stops.slice(1).map((s, k) => ({
    lat1: journey.stops[k].lat, lon1: journey.stops[k].lon, lat2: s.lat, lon2: s.lon, k,
  })) : []), [journey]);
  const stopPoints = useMemo(() => (journey ? journey.stops.map((s, k) => ({ lat: s.lat, lon: s.lon, k })) : []), [journey]);
  const countries = useMemo(() => [...new Set(items.map(d => d.country))].sort(), [items]);
  const toggleFlag = useToggle(sel ?? { id: 0 }, () => load(), toast);

  const Sidebar = (
    <div className="grid gap-6 content-start">
      <div className="grid gap-2">
        <h1 className="display text-[40px]">The globe</h1>
        <p className="text-sm text-fg-2" aria-live="polite"><span className="mono text-fg">{visibleList.length}</span> of {items.length} places shown</p>
      </div>
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3 pointer-events-none z-10" width={16} height={16} />
        <input className="input !pl-10" placeholder="Search destinations" aria-label="Search destinations" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && sug[0]) { const d = items.find(x => x.id === sug[0].id); if (d) select(d); } }} />
        {sug.length > 0 && (
          <div className="absolute z-30 mt-2 w-full rounded-lg bg-surface border border-line p-1.5 shadow-[0_16px_40px_rgb(0_0_0/.5)] rise">
            {sug.map(s => {
              const d = items.find(x => x.id === s.id);
              return <button key={s.id} disabled={!d} onClick={() => d && select(d)} className="w-full text-left px-3 h-10 rounded-md text-sm flex items-center justify-between gap-3 hover:bg-raised cursor-pointer">
                <span className="font-medium truncate">{s.name}</span><span className="text-fg-3 shrink-0">{s.country}</span></button>;
            })}
          </div>
        )}
      </div>
      <label className="field">Country
        <select className="input" value={country} onChange={e => setCountry(e.target.value)}><option value="">All countries</option>{countries.map(c => <option key={c}>{c}</option>)}</select>
      </label>
      <div className="grid gap-3">
        <div className="flex items-center justify-between"><span className="eyebrow">Landscape</span>{filtersOn && <button className="text-xs text-gold hover:underline cursor-pointer" onClick={clearFilters}>Clear filters</button>}</div>
        <ul className="grid gap-1 text-sm text-fg-2">
          {FAMILIES.map(f => (
            <li key={f.key}><button onClick={() => setFamily(family === f.key ? "" : f.key)} aria-pressed={family === f.key}
              className={`w-full flex items-center gap-3 h-9 px-2 rounded-md cursor-pointer transition-colors hover:bg-raised hover:text-fg ${family === f.key ? "bg-raised text-fg" : ""}`}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: f.color }} />{f.name}
              {family === f.key && <motion.span layoutId="fam-on" className="ml-auto w-1.5 h-1.5 rounded-full bg-gold" />}</button></li>
          ))}
        </ul>
      </div>
      <div className="grid gap-2">
        <Toggle on={onlySaved} disabled={!user} onChange={setOnlySaved} icon={<Bookmark width={15} height={15} />}>Saved places only</Toggle>
        <Toggle on={onlyVisited} disabled={!user} onChange={setOnlyVisited} icon={<Flag width={15} height={15} />}>Visited places only</Toggle>
        {!user && <p className="text-xs text-fg-3"><Link to="/login" className="link">Log in</Link> to filter your saved and visited places.</p>}
      </div>
      <div className="grid gap-2">
        <button className="btn btn-gold" onClick={() => setPicker(true)} disabled={!journeys.length}><GlobeIcon width={16} height={16} /> Journey mode</button>
        <button className="btn" onClick={random}><Shuffle width={16} height={16} /> Random destination</button>
      </div>
    </div>
  );

  const hideUi = explorer || !!journey;
  return (
    <div ref={root} className={`relative h-[100svh] overflow-hidden bg-[#040605] transition-[padding] duration-[400ms] ${hideUi ? "pt-0" : "pt-[76px]"}`}>
      {el}
      {/* cinematic sky: few, faint stars */}
      <div aria-hidden className="absolute inset-0 opacity-25 pointer-events-none" style={{ backgroundImage: "url(/globe/night-sky.png)", backgroundSize: "cover", backgroundRepeat: "no-repeat", backgroundPosition: "center" }} />
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(60% 60% at 50% 52%, rgb(30 44 40 / .35), rgb(4 6 5 / 0) 70%), radial-gradient(120% 90% at 50% 50%, transparent 50%, rgb(4 6 5 / .9) 100%)" }} />

      <div className="relative h-full">
        {/* globe stage: full width; the planet glides right when the sidebar is open */}
        <div ref={stage} className={`absolute inset-0 isolate overflow-hidden transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"} ${journey ? "journey-on" : ""}`}>
          <div className={`absolute inset-0 transition-[transform,opacity] ease-[cubic-bezier(.22,1,.36,1)] ${dim ? "opacity-40 duration-300" : "opacity-100 duration-[400ms]"} ${!collapsed && !hideUi ? "lg:translate-x-[150px]" : ""}`}>
            <Globe
              ref={globe}
              width={size.w}
              height={size.h}
              backgroundColor="rgba(0,0,0,0)"
              globeImageUrl={night ? "/globe/earth-night.jpg" : "/globe/earth-blue-marble.jpg"}
              bumpImageUrl="/globe/earth-topology.png"
              showAtmosphere
              atmosphereColor="#a9c4dc"
              atmosphereAltitude={0.12}
              onGlobeReady={onReady}
              htmlElementsData={markers}
              htmlLat="lat"
              htmlLng="lon"
              htmlAltitude={0.005}
              htmlElement={markerFor}
              htmlElementVisibilityModifier={(node: HTMLElement, visible: boolean) => { node.classList.toggle("is-hidden", !visible); }}
              ringsData={rings}
              ringLat="lat"
              ringLng="lon"
              ringColor={() => (t: number) => `rgba(221,183,123,${1 - t})`}
              ringMaxRadius={3}
              ringPropagationSpeed={2}
              ringRepeatPeriod={900}
              arcsData={arcs}
              arcStartLat="lat1" arcStartLng="lon1" arcEndLat="lat2" arcEndLng="lon2"
              arcColor={(a: object) => { const k = (a as { k: number }).k; return k < stopIdx ? ["rgba(221,183,123,.95)", "rgba(221,183,123,.95)"] : ["rgba(240,239,230,.35)", "rgba(240,239,230,.2)"]; }}
              arcStroke={0.45}
              arcAltitudeAutoScale={0.22}
              arcDashLength={(a: object) => ((a as { k: number }).k === stopIdx - 1 ? 0.6 : 1)}
              arcDashGap={(a: object) => ((a as { k: number }).k === stopIdx - 1 ? 0.25 : 0)}
              arcDashAnimateTime={(a: object) => ((a as { k: number }).k === stopIdx - 1 ? 2400 : 0)}
              arcsTransitionDuration={600}
              pointsData={stopPoints}
              pointLat="lat" pointLng="lon"
              pointColor={(p: object) => ((p as { k: number }).k <= stopIdx ? "#DDB77B" : "#F0EFE6")}
              pointAltitude={0.01}
              pointRadius={0.12}
              onGlobeClick={() => selRef.current && close()}
            />
          </div>

          {!hideUi && (
            <>
              {/* mobile: filters button */}
              <button className="btn btn-sm absolute left-4 top-4 lg:hidden" onClick={() => setSheet(true)}><Search width={15} height={15} /> Search and filter</button>
              <p className="absolute right-6 top-6 meta hidden md:block" aria-hidden><span className="text-fg">{visibleList.length}</span> / {items.length} places{band > 0 ? " · zoom to separate groups" : ""}</p>
              {/* controls */}
              <div className={`absolute bottom-6 flex gap-2 transition-[right] duration-500 ${sel ? "right-6 lg:right-[376px]" : "right-6"}`} role="toolbar" aria-label="Globe controls">
                <button className="ctl" onClick={() => zoom(0.75)} aria-label="Zoom in"><Plus width={16} height={16} /></button>
                <button className="ctl" onClick={() => zoom(1 / 0.75)} aria-label="Zoom out"><Minus width={16} height={16} /></button>
                <button className="ctl" onClick={reset} aria-label="Reset view"><Reset width={16} height={16} /></button>
                <button className="ctl" onClick={() => setSpin(v => !v)} aria-pressed={spin} aria-label={spin ? "Stop auto-rotation" : "Start auto-rotation"} title="Auto-rotate">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v4h-4" />{!spin && <path d="M4 4l16 16" />}</svg>
                </button>
                <button className="ctl" onClick={toggleNight} aria-label={night ? "Day view" : "Night view"} aria-pressed={night}>{night ? <Sun width={16} height={16} /> : <Moon width={16} height={16} />}</button>
                <button className="ctl" onClick={() => { setExplorer(true); setSel(null); }} aria-label="Explorer mode: hide controls" title="Explorer mode"><Expand width={16} height={16} /></button>
                <button className="ctl max-md:hidden" onClick={fullscreen} aria-label="Fullscreen" title="Fullscreen">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
                </button>
              </div>
              <p className={`absolute bottom-7 meta hidden md:block transition-[left] duration-[400ms] ${!collapsed ? "lg:left-[330px]" : "left-6"} left-6`}>Drag to rotate · scroll to zoom · Esc to go back</p>
            </>
          )}
          {explorer && !journey && (
            <button className="btn btn-sm absolute right-5 top-5 z-20 bg-surface/80 backdrop-blur" onClick={() => setExplorer(false)}><Close width={14} height={14} /> Exit explorer mode</button>
          )}
        </div>

        {/* collapsible sidebar */}
        {!hideUi && (
          <motion.aside className="hidden lg:block absolute left-0 top-0 bottom-0 w-[300px] z-20 border-r border-line bg-bg/75 backdrop-blur-md"
            initial={false} animate={{ x: collapsed ? -300 : 0 }} transition={{ duration: DUR.sidebar, ease: EASE }} aria-label="Search and filters">
            <Topo seed={5} opacity={0.035} className="text-fg" />
            <div className="relative h-full overflow-y-auto p-7" inert={collapsed}>{Sidebar}</div>
            <button className="absolute top-6 -right-[34px] w-[34px] h-12 grid place-items-center rounded-r-lg bg-surface border border-l-0 border-line text-fg-2 hover:text-fg cursor-pointer"
              onClick={() => setCollapsed(c => !c)} aria-expanded={!collapsed} aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}>
              {collapsed ? <ChevronRight width={16} height={16} /> : <ChevronLeft width={16} height={16} />}
            </button>
          </motion.aside>
        )}
      </div>

      {/* hover preview */}
      <AnimatePresence>
        {hover && !sel && !journey && (
          <motion.div key={hover.d.id} className="gm-preview" style={{ left: Math.min(hover.x - 110, window.innerWidth - 232), top: Math.max(12, hover.y - 200) }}
            initial={{ opacity: 0, y: 6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.icon, ease: EASE }} aria-hidden>
            <div className="relative h-[118px] bg-raised">{hover.d.image && <img src={thumb(hover.d.image)!} alt="" className="absolute inset-0 w-full h-full object-cover" />}</div>
            <div className="px-3 py-2.5 grid gap-0.5">
              <span className="text-[13px] font-semibold leading-tight">{hover.d.name}</span>
              <span className="text-[11.5px] text-fg-2">{hover.d.country}{hover.d.category ? ` · ${label(hover.d.category)}` : ""}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* right information panel / mobile bottom sheet */}
      <AnimatePresence>
        {sel && !journey && (
          <motion.aside key={sel.id} aria-live="polite"
            className={`absolute z-30 right-0 bottom-0 w-full max-lg:top-auto max-lg:h-[68%] max-lg:rounded-t-2xl lg:w-[352px] bg-surface border-l border-line overflow-y-auto shadow-[-24px_0_48px_rgb(0_0_0/.4)] ${explorer ? "top-0" : "top-[76px]"}`}
            initial={{ x: "100%", opacity: 0.6 }} animate={{ x: 0, opacity: 1 }} exit={{ x: "100%", opacity: 0 }} transition={{ duration: .5, ease: EASE }}>
            <div className="relative aspect-[4/3]">
              <motion.div className="absolute inset-0" initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: 6, ease: EASE }}><Img src={sel.image} className="w-full h-full" sizes="352px" alt={`${sel.name}, ${sel.country}`} /></motion.div>
              <div className="scrim" />
              <button className="icon-btn absolute top-4 right-4" onClick={close} aria-label="Close"><Close width={16} height={16} /></button>
              {sel.category && <span className="catlabel absolute left-4 top-4">{label(sel.category)}</span>}
            </div>
            <motion.div className="relative p-6 grid gap-5" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: .07, delayChildren: .2 } } }}>
              <Graticule opacity={0.04} className="text-fg" />
              {[
                <div key="t" className="grid gap-1"><h2 className="display text-[40px]">{sel.name}</h2><p className="text-fg-2">{sel.country}{sel.region ? ` · ${sel.region}` : ""}</p></div>,
                <p key="c" className="meta">{fmtCoord(sel.lat, sel.lon)}</p>,
                <Rating key="r" value={sel.avg} count={sel.reviews} />,
                sel.description ? <p key="d" className="text-fg-2 leading-relaxed">{sel.description}</p> : null,
                <div key="b" className="grid grid-cols-[auto_1fr] gap-2">
                  <button className={`btn ${sel.saved ? "btn-gold" : ""}`} onClick={() => toggleFlag("favorite")} aria-pressed={!!sel.saved}><Bookmark width={16} height={16} filled={sel.saved} />{sel.saved ? "Saved" : "Save"}</button>
                  <button className="btn btn-outline-light" onClick={() => nav(`/destination/${sel.id}`)}>Open destination <ArrowUpRight width={16} height={16} /></button>
                </div>,
                sel.ms !== undefined ? <p key="m" className="meta">Hash table lookup · {sel.ms} ms</p> : null,
              ].filter(Boolean).map((n, k) => <motion.div key={k} className="relative" variants={{ h: { opacity: 0, y: 12 }, s: { opacity: 1, y: 0, transition: { duration: .5, ease: EASE } } }}>{n}</motion.div>)}
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* journey mode */}
      {journey && <JourneyPlayer key={journey.key} journey={journey} globe={globe} onIndex={setStopIdx} onExit={exitJourney} />}
      <AnimatePresence>{picker && <JourneyPicker journeys={journeys} onPick={startJourney} onClose={() => { setPicker(false); if (wanted && !journey) { const n = new URLSearchParams(sp); n.delete("journey"); setSp(n, { replace: true }); } }} />}</AnimatePresence>

      {/* mobile filters sheet */}
      <AnimatePresence>
        {sheet && (
          <>
            <motion.div className="absolute inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)} />
            <motion.div className="absolute z-50 inset-x-0 bottom-0 max-h-[80%] overflow-y-auto rounded-t-2xl bg-surface border-t border-line p-6 lg:hidden"
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: .45, ease: EASE }}>
              <button className="ctl absolute right-4 top-4" onClick={() => setSheet(false)} aria-label="Close filters"><Close width={16} height={16} /></button>
              {Sidebar}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function Toggle({ on, onChange, children, icon, disabled }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode; icon: React.ReactNode; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className="flex items-center justify-between gap-3 h-11 px-3 rounded-lg border border-line hover:border-line-2 text-sm text-fg-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
      <span className="flex items-center gap-2.5">{icon}{children}</span>
      <span className={`relative w-9 h-5 rounded-full transition-colors ${on ? "bg-gold" : "bg-raised border border-line-2"}`}>
        <span className={`absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full transition-all ${on ? "left-[18px] bg-[#17140d]" : "left-[3px] bg-fg-2"}`} />
      </span>
    </button>
  );
}
