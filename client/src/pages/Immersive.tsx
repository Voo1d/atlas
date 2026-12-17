import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { fmtCoord, label, monthRanges, type Detail } from "../api";
import { ChevronLeft, ChevronRight, Close, Pause, Play } from "../icons";
import { DUR, EASE, EASE_IN_OUT } from "../motion";

const HOLD = 8000;

/**
 * Fullscreen photographic mode for one destination: its own photographs only, slow camera movement,
 * minimal type and the credit of every photo. Arrow keys move, Space pauses, Esc leaves.
 * No ambient audio: the project has no licensed recordings matched to these places.
 */
export default function Immersive({ d, onClose }: { d: Detail; onClose: () => void }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const photos = d.photos?.length ? d.photos : d.images.map(url => ({ url, credit: null, license: null, source: null }));
  const n = photos.length;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(!reduce && n > 1);
  const [ui, setUi] = useState(true);
  const idle = useRef<number | undefined>(undefined);

  useEffect(() => {
    const el = box.current;
    el?.requestFullscreen?.().catch(() => { /* overlay still covers the window */ });
    const onFs = () => { if (!document.fullscreenElement) onClose(); };
    document.addEventListener("fullscreenchange", onFs);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.body.style.overflow = "";
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing || n < 2) return;
    const t = window.setTimeout(() => setI(x => (x + 1) % n), HOLD);
    return () => clearTimeout(t);
  }, [i, playing, n]);
  // preload the next photograph
  useEffect(() => { if (n > 1) { const im = new Image(); im.src = photos[(i + 1) % n].url; } }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const wake = () => { setUi(true); clearTimeout(idle.current); idle.current = window.setTimeout(() => setUi(false), 3500); };
  useEffect(() => { wake(); return () => clearTimeout(idle.current); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      wake();
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI(x => (x + 1) % n);
      if (e.key === "ArrowLeft") setI(x => (x - 1 + n) % n);
      if (e.key === " ") { e.preventDefault(); setPlaying(p => !p); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [n, onClose]);

  const p = photos[i];
  const elevRelevant = d.elevation_m != null && (d.elevation_m >= 300 || d.tags.some(t => ["mountain", "volcano", "glacier", "trek"].includes(t)));
  const facts = [
    d.category ? label(d.category) : null,
    elevRelevant ? `${d.elevation_m!.toLocaleString("en-US")} m at marker` : null,
    d.best_months?.length ? `Best ${monthRanges(d.best_months)}` : null,
  ].filter(Boolean) as string[];
  const drift = i % 3 === 0 ? { x: ["-1.5%", "1.5%"] } : i % 3 === 1 ? { y: ["1.5%", "-1.5%"] } : { x: ["1.5%", "-1%"] };

  return (
    <motion.div ref={box} role="dialog" aria-modal="true" aria-label={`${d.name}, immersive photographs`} onMouseMove={wake}
      className={`fixed inset-0 z-[3500] bg-black overflow-hidden ${ui ? "" : "cursor-none"}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.page }}>
      <AnimatePresence initial={false}>
        <motion.div key={p.url} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? .2 : DUR.cinematic, ease: EASE_IN_OUT }}>
          <motion.img src={p.url} alt={`${d.name}, photo ${i + 1} of ${n}`} className="w-full h-full object-cover"
            initial={reduce ? false : { scale: 1.12, ...Object.fromEntries(Object.entries(drift).map(([k, v]) => [k, v[0]])) }}
            animate={reduce ? {} : { scale: 1.02, ...Object.fromEntries(Object.entries(drift).map(([k, v]) => [k, v[1]])) }}
            transition={{ duration: HOLD / 1000 + 2.5, ease: "linear" }} />
        </motion.div>
      </AnimatePresence>
      <div aria-hidden className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_top,rgb(0_0_0/.72)_0%,rgb(0_0_0/.18)_38%,transparent_60%),linear-gradient(to_bottom,rgb(0_0_0/.45),transparent_18%)]" />

      {/* typography */}
      <motion.div className="absolute left-[var(--pad)] right-[var(--pad)] bottom-[max(40px,6vh)] grid gap-4 max-w-[760px]" animate={{ opacity: ui ? 1 : .85 }}>
        <span className="block overflow-hidden"><motion.span className="eyebrow !text-fg/80 block" initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ duration: DUR.text, ease: EASE, delay: .3 }}>{d.country}{d.region ? ` · ${d.region}` : ""}</motion.span></span>
        <h2 className="display text-[clamp(52px,8vw,132px)] leading-[0.92] overflow-hidden pb-1"><motion.span className="block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 1, ease: EASE, delay: .4 }}>{d.name}</motion.span></h2>
        <motion.div className="grid gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.text, ease: EASE, delay: .8 }}>
          <span className="meta !text-fg/75">{fmtCoord(d.lat, d.lon)}{facts.length ? ` · ${facts.join(" · ")}` : ""}</span>
          {d.description && <p className="text-lg text-fg/85 max-w-[52ch]">{d.description}</p>}
        </motion.div>
      </motion.div>

      {/* controls */}
      <motion.div className="absolute inset-x-0 top-0 p-5 flex items-center justify-between gap-4" animate={{ opacity: ui ? 1 : 0 }} transition={{ duration: .4 }}>
        <span className="mono text-sm text-fg/80">{String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
        <div className="flex gap-2">
          {n > 1 && <button className="ctl !bg-black/40 !border-white/20 !text-fg" onClick={() => setPlaying(v => !v)} aria-label={playing ? "Pause slideshow" : "Play slideshow"}>{playing ? <Pause width={16} height={16} /> : <Play width={16} height={16} />}</button>}
          <button className="ctl !bg-black/40 !border-white/20 !text-fg" onClick={onClose} aria-label="Exit immersive mode" autoFocus><Close width={18} height={18} /></button>
        </div>
      </motion.div>
      {n > 1 && (
        <motion.div className="absolute right-5 bottom-[max(40px,6vh)] flex gap-2 max-md:inset-x-3 max-md:justify-between max-md:top-1/2 max-md:bottom-auto max-md:-translate-y-1/2" animate={{ opacity: ui ? 1 : 0 }} transition={{ duration: .4 }}>
          <button className="ctl !w-12 !h-12 !bg-black/40 !border-white/20 !text-fg" onClick={() => setI(x => (x - 1 + n) % n)} aria-label="Previous photo"><ChevronLeft /></button>
          <button className="ctl !w-12 !h-12 !bg-black/40 !border-white/20 !text-fg" onClick={() => setI(x => (x + 1) % n)} aria-label="Next photo"><ChevronRight /></button>
        </motion.div>
      )}
      {/* progress + credit */}
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10" aria-hidden>
        {playing && <motion.div key={`${i}-p`} className="h-full bg-gold origin-left" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: HOLD / 1000, ease: "linear" }} />}
      </div>
      <p className="absolute right-5 bottom-3 text-[11px] text-fg/55 max-w-[60vw] truncate text-right">
        {p.credit ? <>Photo: {p.credit}{p.license ? ` · ${p.license}` : ""}{p.source && <> · <a className="underline hover:text-fg" href={p.source} target="_blank" rel="noreferrer">source</a></>}</> : "Photo supplied with the submission"}
      </p>
    </motion.div>
  );
}
