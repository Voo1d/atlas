import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { GlobeMethods } from "react-globe.gl";
import { api, fmtCoord, label, thumb, type Dest } from "../api";
import { useAuth } from "../auth";
import { Img } from "../components";
import { ArrowUpRight, Bookmark, ChevronLeft, ChevronRight, Close, Pause, Play } from "../icons";
import { DUR, EASE, EASE_IN_OUT } from "../motion";

export type Stop = Dest & { note: string | null };
export interface Journey { key: string; title: string; blurb: string; stops: Stop[] }

const SPEEDS = [0.5, 1, 1.5, 2];

/** List of generated journeys. */
export function JourneyPicker({ journeys, onPick, onClose }: { journeys: Journey[]; onPick: (j: Journey) => void; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <motion.div className="absolute inset-0 top-[76px] z-[60] grid place-items-center p-4 bg-[#040605]/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose} role="dialog" aria-modal="true" aria-label="Choose a journey">
      <motion.div className="w-full max-w-[880px] max-h-[86%] overflow-y-auto panel p-6 md:p-8 grid gap-6" onClick={e => e.stopPropagation()}
        initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ duration: DUR.sidebar, ease: EASE }}>
        <div className="flex items-start justify-between gap-6">
          <div className="grid gap-2">
            <span className="eyebrow eyebrow-gold">Journey mode</span>
            <h2 className="display text-[44px]">Choose a route.</h2>
            <p className="text-sm text-fg-2 max-w-lg">Each journey is built from places in the database and flies between their recorded coordinates.</p>
          </div>
          <button className="ctl shrink-0" onClick={onClose} aria-label="Close" autoFocus><Close width={16} height={16} /></button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {journeys.map(j => (
            <li key={j.key}>
              <button onClick={() => onPick(j)} className="group w-full text-left rounded-xl border border-line hover:border-gold/70 bg-raised/40 hover:bg-raised transition-colors p-4 grid grid-cols-[96px_1fr] gap-4 cursor-pointer">
                <span className="relative h-[72px] rounded-md overflow-hidden bg-surface">
                  {j.stops.slice(0, 3).map((s, k) => s.image && (
                    <img key={s.id} src={thumb(s.image)!} alt="" className="absolute top-0 h-full object-cover border-r border-bg" style={{ left: `${k * 33.3}%`, width: "34%" }} />
                  ))}
                </span>
                <span className="grid gap-1 content-start">
                  <span className="serif text-2xl leading-tight group-hover:text-gold transition-colors">{j.title}</span>
                  <span className="text-xs text-fg-2">{j.blurb}</span>
                  <span className="meta">{j.stops.length} stops · {j.stops.slice(0, 3).map(s => s.name).join(", ")}{j.stops.length > 3 ? "…" : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </motion.div>
    </motion.div>
  );
}

/**
 * Plays a journey on the globe: rotate towards the stop, approach, reveal its photograph, pull back, fly on.
 * Every camera target is the stop's stored latitude / longitude.
 */
export function JourneyPlayer({ journey, globe, onIndex, onExit }: {
  journey: Journey; globe: React.RefObject<GlobeMethods | undefined>; onIndex: (i: number) => void; onExit: () => void;
}) {
  const reduce = useReducedMotion();
  const { user } = useAuth();
  const nav = useNavigate();
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"fly" | "photo" | "return">("fly");
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [saved, setSaved] = useState<Record<number, boolean>>(() => Object.fromEntries(journey.stops.map(s => [s.id, !!s.saved])));
  const [done, setDone] = useState(false);
  const timers = useRef<number[]>([]);
  const n = journey.stops.length;
  const s = journey.stops[idx];

  useEffect(() => { onIndex(idx); }, [idx, onIndex]);
  useEffect(() => {
    const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
    clear();
    const g = globe.current;
    if (!g || !s) return clear;
    const ms = (v: number) => (reduce ? Math.min(v, 300) : v) / speed;
    const later = (fn: () => void, t: number) => timers.current.push(window.setTimeout(fn, t));
    const c = g.controls(); c.autoRotate = false;
    if (phase === "fly") {
      setDone(false);
      const flyT = ms(1700), nearT = ms(1500);
      g.pointOfView({ lat: s.lat, lng: s.lon, altitude: 2.0 }, flyT);        // 1. rotate towards the stop
      later(() => g.pointOfView({ lat: s.lat, lng: s.lon, altitude: 0.62 }, nearT), flyT); // 2. approach
      later(() => setPhase("photo"), flyT + nearT);
    } else if (phase === "photo") {
      if (playing) later(() => setPhase("return"), ms(7000));               // 3-4. photograph and facts
    } else {
      g.pointOfView({ lat: s.lat, lng: s.lon, altitude: 2.0 }, ms(1300));   // 5. back to Earth
      later(() => {
        if (idx < n - 1) { setIdx(i => i + 1); setPhase("fly"); }           // 6. next stop
        else { setPlaying(false); setDone(true); }
      }, ms(1300));
    }
    return clear;
  }, [idx, phase, playing, speed]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (i: number) => { setIdx(Math.max(0, Math.min(n - 1, i))); setPhase("fly"); setDone(false); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Escape") onExit();
      if (e.key === "ArrowRight") goTo(idx + 1);
      if (e.key === "ArrowLeft") goTo(idx - 1);
      if (e.key === " ") { e.preventDefault(); setPlaying(p => !p); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSave = async () => {
    if (!user) return nav("/login");
    const r = await api<{ active: boolean }>(`/destinations/${s.id}/favorite`, { method: "POST", body: {} }).catch(() => null);
    if (r) setSaved(m => ({ ...m, [s.id]: r.active }));
  };
  const showPhoto = phase === "photo";

  return (
    <>
      {/* photograph: opens as a circle from the point the camera approached */}
      <AnimatePresence>
        {showPhoto && s && (
          <motion.div key={s.id} className="absolute inset-0 z-40 overflow-hidden"
            initial={{ clipPath: "circle(0% at 50% 50%)" }} animate={{ clipPath: "circle(150% at 50% 50%)" }} exit={{ clipPath: "circle(0% at 50% 50%)", opacity: 0 }}
            transition={{ duration: reduce ? .2 : DUR.cinematic / speed, ease: EASE_IN_OUT }}>
            <motion.div className="absolute inset-0" initial={{ scale: 1.15 }} animate={{ scale: 1.02 }} transition={{ duration: 9 / speed, ease: "linear" }}>
              <Img src={s.image} full eager className="w-full h-full" sizes="100vw" alt={`${s.name}, ${s.country}`} />
            </motion.div>
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(6_9_7/.82)_0%,rgb(6_9_7/.35)_50%,rgb(6_9_7/0)_75%),linear-gradient(to_top,rgb(6_9_7/.85),transparent_45%)]" />
            <motion.div className="absolute left-[var(--pad)] bottom-32 max-w-[560px] grid gap-4" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: .09, delayChildren: .5 / speed } } }}>
              {[
                <span key="n" className="eyebrow eyebrow-gold">{journey.title} · stop {idx + 1} of {n}</span>,
                s.note ? <span key="o" className="text-sm text-gold/90">{s.note}</span> : null,
                <h2 key="t" className="display text-[clamp(48px,6vw,96px)] leading-[0.95]">{s.name}</h2>,
                <p key="c" className="text-fg/85">{s.country}{s.category ? ` · ${label(s.category)}` : ""}</p>,
                <p key="g" className="meta !text-fg/70">{fmtCoord(s.lat, s.lon)}</p>,
                s.description ? <p key="d" className="text-fg/80 leading-relaxed">{s.description}</p> : null,
                <div key="b" className="flex flex-wrap gap-2 pt-2">
                  <Link to={`/destination/${s.id}`} className="btn btn-gold btn-sm">Open destination <ArrowUpRight width={14} height={14} /></Link>
                  <button className={`btn btn-sm ${saved[s.id] ? "btn-gold" : "btn-outline-light"}`} aria-pressed={!!saved[s.id]} onClick={toggleSave}>
                    <Bookmark width={14} height={14} filled={saved[s.id]} /> {saved[s.id] ? "Saved" : "Save"}
                  </button>
                </div>,
              ].filter(Boolean).map((el, k) => (
                <motion.div key={k} variants={{ h: { opacity: 0, y: 14 }, s: { opacity: 1, y: 0, transition: { duration: DUR.text, ease: EASE } } }}>{el}</motion.div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* travelling caption while flying */}
      <AnimatePresence>
        {phase !== "photo" && s && (
          <motion.div key={`cap-${s.id}-${done}`} className="absolute z-30 left-1/2 -translate-x-1/2 top-[96px] text-center grid gap-1 pointer-events-none"
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .5, ease: EASE }}>
            <span className="eyebrow !text-fg/70">{done ? "Journey complete" : phase === "fly" ? `Flying to stop ${idx + 1} of ${n}` : "Returning to orbit"}</span>
            <span className="serif text-3xl [text-shadow:0_2px_20px_rgb(0_0_0/.8)]">{done ? journey.title : s.name}</span>
            {!done && <span className="meta !text-fg/70">{fmtCoord(s.lat, s.lon)}</span>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* playback controls */}
      <motion.div role="toolbar" aria-label="Journey controls"
        className="absolute z-50 left-1/2 -translate-x-1/2 bottom-6 w-[min(760px,calc(100%-24px))] rounded-xl bg-surface/92 backdrop-blur-md border border-line-2 shadow-[0_20px_50px_rgb(0_0_0/.5)] p-3 grid gap-3"
        initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: DUR.sidebar, ease: EASE }}>
        <div className="flex items-center gap-2">
          <button className="ctl" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label="Previous destination"><ChevronLeft /></button>
          <button className="ctl !bg-gold !text-[#17140d] !border-gold" onClick={() => { if (done) { goTo(0); setPlaying(true); } else setPlaying(p => !p); }} aria-label={playing ? "Pause journey" : "Play journey"}>
            {playing ? <Pause width={16} height={16} /> : <Play width={16} height={16} />}
          </button>
          <button className="ctl" onClick={() => goTo(idx + 1)} disabled={idx === n - 1} aria-label="Next destination"><ChevronRight /></button>
          <button className="btn btn-sm btn-quiet mono !px-3" onClick={() => setSpeed(v => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length])} aria-label={`Playback speed ${speed} times, change`}>{speed}×</button>
          <div className="flex-1 min-w-0 px-2">
            <span className="block text-sm font-semibold truncate">{journey.title}</span>
            <span className="block meta truncate">{s?.name} · {s?.country}</span>
          </div>
          <span className="mono text-sm text-fg-2 shrink-0" aria-live="polite">{String(idx + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
          <button className="ctl" onClick={onExit} aria-label="Exit journey"><Close width={16} height={16} /></button>
        </div>
        <div className="flex gap-1" role="group" aria-label="Stops">
          {journey.stops.map((st, k) => (
            <button key={st.id} onClick={() => goTo(k)} aria-label={`Go to stop ${k + 1}: ${st.name}`} aria-current={k === idx ? "step" : undefined}
              className="group relative flex-1 h-4 cursor-pointer">
              <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-fg/15 overflow-hidden">
                <motion.span className="absolute inset-y-0 left-0 bg-gold" initial={false}
                  animate={{ width: k < idx || (k === idx && done) ? "100%" : k === idx ? (phase === "fly" ? "30%" : phase === "photo" ? "70%" : "100%") : "0%" }}
                  transition={{ duration: k === idx ? (phase === "photo" ? 7 / speed : 1.4 / speed) : .3, ease: "linear" }} />
              </span>
            </button>
          ))}
        </div>
      </motion.div>
    </>
  );
}
