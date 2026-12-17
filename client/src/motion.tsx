import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { Peak } from "./icons";

/**
 * Motion system. Every animation in ATLAS takes its duration from here, so timing stays consistent.
 * Values in seconds; see index.css for the matching CSS custom properties.
 */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;
export const DUR = {
  hover: 0.2, icon: 0.25, dropdown: 0.26, sidebar: 0.4, page: 0.36,
  image: 1.0, text: 0.85, cinematic: 1.8, flyTo: 1.6, stagger: 0.08,
} as const;

/** True when the device asks for less motion or is a small / low-power screen. */
export function useLite() {
  const reduce = useReducedMotion();
  const [small, setSmall] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 820px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 820px)");
    const on = () => setSmall(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const weak = typeof navigator !== "undefined" && (navigator.hardwareConcurrency ?? 8) <= 2;
  return { reduce: !!reduce, small, lite: !!reduce || small || weak };
}

/** Masked line reveal: each line slides up from behind its own clipping box. */
export function TextReveal({ lines, className = "", lineClass = "", delay = 0, as = "h2", inView = true }: {
  lines: ReactNode[]; className?: string; lineClass?: string; delay?: number; as?: "h1" | "h2" | "h3" | "p"; inView?: boolean;
}) {
  const reduce = useReducedMotion();
  const Tag = as;
  return (
    <Tag className={className}>
      {lines.map((l, k) => (
        <span key={k} className="block overflow-hidden pb-[0.1em] -mb-[0.1em]">
          <motion.span className={`block ${lineClass}`}
            initial={reduce ? false : { y: "108%" }}
            {...(inView ? { whileInView: { y: "0%" }, viewport: { once: true, margin: "0px 0px -10% 0px" } } : { animate: { y: "0%" } })}
            transition={{ duration: DUR.text, ease: EASE, delay: delay + k * DUR.stagger }}>{l}</motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** Image mask reveal: the frame opens upward while the photograph settles from a slight zoom. */
export function MaskReveal({ children, className = "", delay = 0, from = "bottom" }: { children: ReactNode; className?: string; delay?: number; from?: "bottom" | "left" }) {
  const reduce = useReducedMotion();
  const hidden = from === "bottom" ? "inset(100% 0% 0% 0%)" : "inset(0% 100% 0% 0%)";
  return (
    <motion.div className={className}
      initial={reduce ? false : { clipPath: hidden }} whileInView={{ clipPath: "inset(0% 0% 0% 0%)" }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={{ duration: DUR.image, ease: EASE_IN_OUT, delay }}>
      <motion.div className="w-full h-full" initial={reduce ? false : { scale: 1.12 }} whileInView={{ scale: 1 }} viewport={{ once: true }}
        transition={{ duration: DUR.image * 1.4, ease: EASE, delay }}>{children}</motion.div>
    </motion.div>
  );
}

/** 2px gold line at the very top that tracks page scroll. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const x = useSpring(scrollYProgress, { stiffness: 220, damping: 40, mass: .3 });
  return <motion.div aria-hidden className="fixed left-0 right-0 top-0 h-[2px] z-[1500] origin-left bg-gold" style={{ scaleX: x }} />;
}

/** Vertical chapter navigation for the landing page (large screens only). */
export function ChapterNav({ chapters }: { chapters: { id: string; label: string }[] }) {
  const [active, setActive] = useState(chapters[0]?.id);
  useEffect(() => {
    const els = chapters.map(c => document.getElementById(c.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: "-45% 0px -50% 0px" });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
  }, [chapters]);
  return (
    <nav aria-label="Page chapters" className="chapnav hidden 2xl:flex">
      {chapters.map((c, k) => (
        <a key={c.id} href={`#${c.id}`} aria-current={active === c.id ? "true" : undefined}
          onClick={e => { e.preventDefault(); document.getElementById(c.id)?.scrollIntoView({ behavior: "smooth" }); }}>
          <span className="mono">{String(k + 1).padStart(2, "0")}</span><span className="lbl">{c.label}</span>
        </a>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ topographic identity */

/** Contour lines generated once from layered sine fields; decorative, aria-hidden, 3-7 % opacity. */
export function Topo({ className = "", seed = 1, opacity = 0.05, lines = 14 }: { className?: string; seed?: number; opacity?: number; lines?: number }) {
  const paths: string[] = [];
  for (let i = 0; i < lines; i++) {
    let d = "";
    for (let x = 0; x <= 100; x += 2) {
      const y = 6 + i * (88 / lines) + Math.sin((x + seed * 13) / 9 + i * .7) * 2.6 + Math.sin((x * 1.7 + seed * 7) / 17 + i * .3) * 3.4;
      d += `${x === 0 ? "M" : "L"}${x},${y.toFixed(2)} `;
    }
    paths.push(d);
  }
  return (
    <svg aria-hidden className={`pointer-events-none absolute inset-0 w-full h-full ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ opacity }}>
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={i % 5 === 0 ? .22 : .12} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

/** Latitude / longitude grid with small degree marks along the edge. */
export function Graticule({ className = "", opacity = 0.05 }: { className?: string; opacity?: number }) {
  return (
    <svg aria-hidden className={`pointer-events-none absolute inset-0 w-full h-full ${className}`} style={{ opacity }}>
      <defs>
        <pattern id="atlas-grat" width="120" height="120" patternUnits="userSpaceOnUse">
          <path d="M120 0H0V120" fill="none" stroke="currentColor" strokeWidth=".6" />
          <path d="M60 0v6M0 60h6" stroke="currentColor" strokeWidth=".6" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#atlas-grat)" />
    </svg>
  );
}

/** Small compass rose used as a section mark. */
export function Compass({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth=".8">
      <circle cx="16" cy="16" r="13" opacity=".5" />
      <path d="M16 2v4M16 26v4M2 16h4M26 16h4" opacity=".6" />
      <path d="M16 6l2.2 10L16 26l-2.2-10z" fill="currentColor" fillOpacity=".25" />
      <text x="16" y="1.6" fontSize="3.4" textAnchor="middle" fill="currentColor" stroke="none" dominantBaseline="hanging" opacity=".8">N</text>
    </svg>
  );
}

/* ------------------------------------------------------------------ loader */

/**
 * Branded loader for the first visit only. It appears only if loading is actually slow (after 250 ms),
 * never adds delay, and is skipped on later navigations within the session.
 */
export function Loader() {
  const [state, setState] = useState<"idle" | "show" | "out" | "done">(() =>
    typeof sessionStorage !== "undefined" && sessionStorage.getItem("atlas_seen") ? "done" : "idle");
  const shown = useRef(false);
  useEffect(() => {
    if (state === "done") return;
    const t = setTimeout(() => { shown.current = true; setState(s => (s === "idle" ? "show" : s)); }, 250);
    const finish = () => {
      sessionStorage.setItem("atlas_seen", "1");
      clearTimeout(t);
      if (!shown.current) { setState("done"); return; }
      setState("out"); setTimeout(() => setState("done"), 700);
    };
    let fired = false;
    const once = () => { if (!fired) { fired = true; finish(); } };
    const isHome = window.location.pathname === "/";
    if (isHome) window.addEventListener("atlas:ready", once, { once: true });
    else document.fonts.ready.then(once);
    const safety = setTimeout(once, 8000); // never block the page
    return () => { clearTimeout(t); clearTimeout(safety); window.removeEventListener("atlas:ready", once); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === "done" || state === "idle") return null;
  return (
    <motion.div className="fixed inset-0 z-[4000] bg-[#080b09] grid place-items-center" role="status" aria-label="Loading ATLAS"
      initial={{ opacity: 1 }} animate={{ opacity: state === "out" ? 0 : 1 }} transition={{ duration: .7, ease: EASE }}>
      <div className="grid justify-items-center gap-6">
        <div className="flex items-center gap-3 text-fg"><Peak width={26} height={26} className="text-gold" /><span className="text-[17px] font-semibold tracking-[0.34em]">ATLAS</span></div>
        <svg width="220" height="24" viewBox="0 0 220 24" aria-hidden>
          <path className="loader-line" d="M0 16 C 30 4, 50 22, 80 12 S 130 4, 150 14 S 200 20, 220 8" fill="none" stroke="var(--color-gold)" strokeWidth="1" />
          <path d="M0 20 C 30 10, 50 26, 80 17 S 130 10, 150 19 S 200 24, 220 14" fill="none" stroke="var(--color-line-2)" strokeWidth=".7" />
        </svg>
      </div>
    </motion.div>
  );
}
