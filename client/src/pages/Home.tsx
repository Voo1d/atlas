import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import type { GlobeMethods } from "react-globe.gl";
import { api, fmtCoord, monthRanges, type Dest } from "../api";
import { CountUp, EASE, Img, Rating, Reveal, SectionHead } from "../components";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Heart } from "../icons";
import { ChapterNav, Compass, DUR, EASE_IN_OUT, Graticule, MaskReveal, Topo, useLite } from "../motion";

const HomeGlobe = lazy(() => import("./HomeGlobe"));

type B = Dest & { best_months?: number[] };
interface Extreme { k: string; note: string; id: number; name: string; country: string; lat: number; lon: number; v: number | null }
interface HomeData {
  stats: { destinations: number; countries: number; reviews: number; categories: number };
  hero: B[]; story: (B & { scene: string })[]; featured: B | null; hidden: B[]; top: B[]; closing: B | null;
  categories: { key: string; label: string; blurb: string; tags: string[]; count: number; image: string | null; place: string | null }[];
  continents: { name: string; count: number; image: string | null; place: string | null }[];
  seasons: Record<string, { count: number; places: B[] }>;
  extremes: Extreme[];
  points: { id: number; lat: number; lon: number }[];
}

const isMobile = () => typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;

/* ------------------------------------------------------------ 01 hero */
const SLIDE_MS = 9000;

/** Mean luminance (0..1) of the left 60 % of a photograph, where the headline sits. */
function leftLuminance(img: HTMLImageElement) {
  try {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 18;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, 32, 18);
    const px = x.getImageData(0, 0, 19, 18).data;
    let sum = 0;
    for (let k = 0; k < px.length; k += 4) sum += (0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2]) / 255;
    return sum / (px.length / 4);
  } catch { return 0.45; }
}

function Hero({ slides }: { slides: B[] }) {
  const ref = useRef<HTMLElement>(null);
  const { lite } = useLite();
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [lum, setLum] = useState<Record<number, number>>({});
  const resume = useRef<number | undefined>(undefined);
  const ready = useRef(false);

  // scroll: background, headline, description and coordinates move at different speeds
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const bgY = useTransform(p, [0, 1], ["0%", lite ? "0%" : "22%"]);
  const headY = useTransform(p, [0, .6], [0, lite ? 0 : -90]);
  const descY = useTransform(p, [0, .6], [0, lite ? 0 : -140]);
  const coordY = useTransform(p, [0, .6], [0, lite ? 0 : -40]);
  const fade = useTransform(p, [0, .5], [1, 0]);
  // pointer depth parallax, at most 12 px for the photograph and 6 px (opposite) for the type
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 }), sy = useSpring(my, { stiffness: 60, damping: 20 });
  const bgX = useTransform(sx, v => v * -12), bgPY = useTransform(sy, v => v * -10);
  const fgX = useTransform(sx, v => v * 6), fgPY = useTransform(sy, v => v * 4);
  const onMove = (e: React.MouseEvent) => {
    if (lite) return;
    const r = ref.current!.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width * 2 - 1); my.set((e.clientY - r.top) / r.height * 2 - 1);
  };

  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const t = window.setTimeout(() => setI(x => (x + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, slides.length]);
  useEffect(() => () => clearTimeout(resume.current), []);
  const go = (k: number) => {
    setI(k); setPaused(true);
    clearTimeout(resume.current);
    resume.current = window.setTimeout(() => setPaused(false), 15000); // resume after 15 s without interaction
  };
  const s = slides[i];
  // preload only the next slide
  useEffect(() => { const n = slides[(i + 1) % slides.length]; if (n?.image) { const im = new Image(); im.src = n.image; } }, [i, slides]);

  // the overlay strengthens only for bright photographs
  const L = s ? lum[s.id] ?? 0.45 : 0.45;
  const boost = Math.min(1, Math.max(0, (L - 0.32) / 0.4));
  const surprise = async () => { const r = await api<{ id: number } | null>("/random").catch(() => null); if (r) nav(`/destination/${r.id}`); };
  const line = (delay: number) => ({ initial: { y: "110%" }, animate: { y: "0%" }, transition: { duration: 1.05, ease: EASE, delay } });

  return (
    <section id="intro" ref={ref} onMouseMove={onMove} className="relative h-[100svh] min-h-[640px] overflow-hidden grain" aria-label="Introduction" aria-roledescription="carousel">
      {/* layer 1: photograph (scroll + pointer parallax, Ken Burns per slide) */}
      <motion.div className="absolute inset-[-3%] h-[112%]" style={{ y: bgY }}>
        <motion.div className="absolute inset-0" style={{ x: bgX, y: bgPY }}>
          <AnimatePresence initial={false}>
            {s && (
              <motion.div key={s.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.cinematic, ease: EASE_IN_OUT }}>
                <motion.img src={s.image!} alt={`${s.name}, ${s.country}`} className="w-full h-full object-cover" decoding="async" fetchPriority={i === 0 ? "high" : "auto"}
                  initial={lite ? false : { scale: 1.14, x: i % 2 ? "-1.5%" : "1.5%" }} animate={lite ? {} : { scale: 1.02, x: "0%" }}
                  transition={{ duration: SLIDE_MS / 1000 + 2, ease: "linear" }}
                  onLoad={e => {
                    const v = leftLuminance(e.currentTarget);
                    setLum(m => ({ ...m, [s.id]: v }));
                    if (!ready.current) { ready.current = true; window.dispatchEvent(new Event("atlas:ready")); }
                  }} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
      {/* layer 2: atmosphere, adapted to the photograph's brightness */}
      <div aria-hidden className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(110% 70% at 18% 55%, rgb(12 16 14 / .62) 0%, rgb(12 16 14 / .26) 45%, rgb(12 16 14 / 0) 72%), linear-gradient(to bottom, rgb(12 16 14 / .5) 0%, rgb(12 16 14 / 0) 20%)" }} />
      <motion.div aria-hidden className="absolute inset-0 pointer-events-none" animate={{ opacity: boost }} transition={{ duration: DUR.cinematic, ease: EASE_IN_OUT }}
        style={{ background: "radial-gradient(90% 60% at 16% 55%, rgb(8 11 9 / .55) 0%, rgb(8 11 9 / 0) 70%)" }} />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[36%] pointer-events-none bg-gradient-to-t from-bg via-bg/60 to-transparent" />

      {/* layer 3: typography */}
      <motion.div className="relative z-10 h-full flex items-center" style={{ opacity: fade, x: fgX, y: fgPY }}>
        <div className="w-full pl-[8vw] pr-[var(--pad)] pt-10">
          <motion.div style={{ y: headY }}>
            <motion.p className="eyebrow !text-fg/80 mb-7" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, ease: EASE, delay: .2 }}>The world is still wild</motion.p>
            <h1 className="display text-[clamp(52px,7.6vw,120px)] leading-[0.95] md:whitespace-nowrap">
              <span className="block overflow-hidden pb-[0.08em]"><motion.span className="block" {...line(.35)}>Beyond the ordinary.</motion.span></span>
              <span className="block overflow-hidden pb-[0.12em]"><motion.span className="block italic text-gold/85" {...line(.55)}>Into the wild.</motion.span></span>
            </h1>
          </motion.div>
          <motion.div style={{ y: descY }}>
            <motion.p className="mt-7 text-lg md:text-xl text-fg/85 max-w-xl" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .9, ease: EASE, delay: 1.15 }}>
              Discover extraordinary places. Experience the planet differently.
            </motion.p>
            <div className="mt-10 flex flex-wrap gap-3">
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, ease: EASE, delay: 1.4 }}>
                <Link to="/explore" className="btn btn-gold btn-lg">Explore the world <ArrowRight width={16} height={16} /></Link>
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, ease: EASE, delay: 1.5 }}>
                <button onClick={surprise} className="btn btn-outline-light btn-lg">Surprise me</button>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* bottom-left: scroll indicator */}
      <motion.div className="absolute z-10 left-[8vw] bottom-9 hidden md:flex items-center gap-4" style={{ opacity: fade }}>
        <span className="relative block w-px h-14 bg-fg/20 overflow-hidden" aria-hidden>
          <motion.span className="absolute left-0 top-0 w-px h-5 bg-gold" animate={lite ? {} : { y: [-20, 56] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
        </span>
        <span className="eyebrow !text-fg/70">Scroll to explore</span>
      </motion.div>

      {/* bottom-right: the photographed place, synchronised with the slide; indicators are clickable */}
      {s && (
        <motion.div className="absolute z-10 right-[var(--pad)] bottom-9 hidden sm:block text-right" style={{ opacity: fade, y: coordY }}>
          <AnimatePresence mode="wait">
            <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .6, ease: EASE }} aria-live="polite">
              <Link to={`/destination/${s.id}`} className="group grid gap-1 justify-items-end">
                <span className="serif text-2xl group-hover:text-gold transition-colors">{s.name}</span>
                <span className="text-sm text-fg/75">{s.country}</span>
                <span className="meta !text-fg/65">{fmtCoord(s.lat, s.lon)}</span>
              </Link>
            </motion.div>
          </AnimatePresence>
          <div className="mt-4 flex items-center justify-end gap-3" onMouseEnter={() => setPaused(true)} onMouseLeave={() => { clearTimeout(resume.current); resume.current = window.setTimeout(() => setPaused(false), 4000); }}>
            <span className="meta !text-fg/70">{String(i + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
            <span className="flex gap-1.5" role="tablist" aria-label="Slides">
              {slides.map((sl, k) => (
                <button key={sl.id} role="tab" aria-selected={k === i} aria-current={k === i ? "true" : undefined} aria-label={`Show ${sl.name}`}
                  className={`hero-dot ${paused ? "paused" : ""} ${k < i ? "done" : ""}`} style={{ ["--slide" as string]: `${SLIDE_MS}ms` }}
                  onClick={() => go(k)}>
                  <span key={k === i ? `${i}-on` : "off"} className="fill" />
                </button>
              ))}
            </span>
          </div>
        </motion.div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ 02 statistics */
function Stats({ stats }: { stats: HomeData["stats"] }) {
  const items: [number, string][] = [[stats.destinations, "Destinations"], [stats.countries, "Countries"], [stats.reviews, "Reviews"], [stats.categories, "Natural categories"]];
  return (
    <section className="relative overflow-hidden" aria-label="ATLAS in numbers">
      <Graticule opacity={0.05} className="text-fg" />
      <div className="wrap relative grid grid-cols-2 md:grid-cols-4 border-y border-line">
        {items.map(([n, l], k) => (
          <Reveal key={l} delay={k * .08} className={`relative py-12 md:py-14 px-2 md:px-10 ${k > 0 ? "md:border-l border-line" : ""} ${k % 2 ? "border-l md:border-l" : ""} ${k > 1 ? "border-t md:border-t-0" : ""} border-line`}>
            <span className="meta absolute top-4 right-3 md:right-6 !text-[10px] opacity-70">{String(k + 1).padStart(2, "0")}</span>
            <CountUp to={n} className="mono block text-[44px] md:text-[56px] leading-none font-normal text-fg" />
            <span className="eyebrow block mt-4">{l}</span>
          </Reveal>
        ))}
      </div>
      <p className="wrap relative meta pt-3 text-right">Counted live from the ATLAS database</p>
    </section>
  );
}

/* ------------------------------------------------------------ 03 the many faces of earth */
const SCENES = [
  { key: "mountains", n: "01", label: "Mountains", text: <>From the highest <span className="italic text-gold/90">peaks…</span></> },
  { key: "deserts", n: "02", label: "Deserts", text: <>…across endless <span className="italic text-gold/90">horizons…</span></> },
  { key: "oceans", n: "03", label: "Oceans", text: <>…to the deepest <span className="italic text-gold/90">blue.</span></> },
  { key: "earth", n: "04", label: "Earth", text: <>One planet.<br /><span className="italic text-gold/90">Infinite wonders.</span></> },
];
// scroll windows per scene: [fade in start, fully in, start out, fully out]
const WIN = [[0, 0.03, 0.19, 0.25], [0.25, 0.31, 0.44, 0.5], [0.5, 0.56, 0.69, 0.75], [0.8, 0.87, 0.99, 1]];

function SceneText({ p, k, children }: { p: MotionValue<number>; k: number; children: React.ReactNode }) {
  const [a, b, c, d] = WIN[k];
  // the first line is already in place when the section pins; the last one stays until the end
  const first = k === 0, last = k === WIN.length - 1;
  const opacity = useTransform(p, [a, b, c, d], [first ? 1 : 0, 1, 1, last ? 1 : 0]);
  const y = useTransform(p, [a, b, c, d], [first ? "0%" : "70%", "0%", "0%", last ? "0%" : "-50%"]);
  return (
    <motion.div className="absolute inset-0 flex items-end md:items-center pointer-events-none" style={{ opacity }}>
      <div className="wrap pb-28 md:pb-0">
        <span className="block overflow-hidden">
          <motion.h3 className="display text-[clamp(48px,7.2vw,124px)] leading-[0.98] max-w-[13ch] will-change-transform [text-shadow:0_2px_24px_rgb(0_0_0/.45)]" style={{ y }}>{children}</motion.h3>
        </span>
      </div>
    </motion.div>
  );
}

function Earth({ size, tx }: { size: string; tx?: MotionValue<string> }) {
  return (
    <div className="earth" style={{ width: size, height: size }} role="img" aria-label="Planet Earth, from the NASA Blue Marble mosaic">
      <motion.div className="tex" style={tx ? { x: tx } : undefined} />
    </div>
  );
}

function Story({ scenes }: { scenes: HomeData["story"] }) {
  const ref = useRef<HTMLElement>(null);
  const { lite } = useLite();
  const near = useInView(ref, { margin: "1200px 0px 1200px 0px", once: true });
  const { scrollYProgress: raw } = useScroll({ target: ref, offset: ["start start", "end end"] });
  // a mouse wheel moves the page in ~100px steps; a light spring turns those steps into continuous motion
  const p = useSpring(raw, { stiffness: 170, damping: 32, mass: 0.35, restDelta: 0.0002 });
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, "change", v => setActive(v < .25 ? 0 : v < .5 ? 1 : v < .76 ? 2 : 3));
  // camera moves
  const mScale = useTransform(p, [0, .34], [1, 1.3]);
  // wipes are done with transforms (GPU-composited) instead of clip-path, which repaints the whole screen every frame
  const dWipe = useTransform(p, [.21, .33], [100, 0]);
  const dOuter = useTransform(dWipe, v => `${v}%`), dInner = useTransform(dWipe, v => `${-v}%`);
  const dX = useTransform(p, [.21, .62], ["5%", "-6%"]);
  const oWipe = useTransform(p, [.46, .58], [100, 0]);
  const oOuter = useTransform(oWipe, v => `${v}%`), oInner = useTransform(oWipe, v => `${-v}%`);
  const oY = useTransform(p, [.46, .86], ["-5%", "4%"]);
  const dark = useTransform(p, [.71, .8], [0, 1]);
  const eOpacity = useTransform(p, [.77, .86], [0, 1]);
  const eScale = useTransform(p, [.75, 1], [.55, 1]);
  const eTex = useTransform(p, [.72, 1], ["0%", "-22%"]);
  const bar = useTransform(p, [0, 1], [0, 1]);
  const img = (k: string) => scenes.find(s => s.scene === k);
  const jump = (k: number) => {
    const el = ref.current!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + span * [0.08, 0.36, 0.62, 0.92][k], behavior: "smooth" });
  };
  if (scenes.length < 3) return null;

  if (lite) {
    return (
      <section id="earth" aria-label="The many faces of Earth" className="relative">
        {SCENES.map((sc, k) => {
          const d = img(sc.key);
          return (
            <div key={sc.key} className="relative h-[78svh] min-h-[460px] overflow-hidden grid items-end">
              {d ? <Img src={d.image} full className="absolute inset-0 w-full h-full" sizes="100vw" alt={`${d.name}, ${d.country}`} />
                : <div className="absolute inset-0 bg-[#040605] grid place-items-center"><Earth size="min(70vw,360px)" /></div>}
              <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-bg/10" />
              <Reveal className="relative wrap pb-14 grid gap-3">
                <span className="eyebrow eyebrow-gold">{k === 0 ? "The many faces of Earth · " : ""}{sc.n} — {sc.label}</span>
                <h3 className="display text-[clamp(40px,11vw,64px)]">{sc.text}</h3>
                {d && <span className="meta !text-fg/70">{d.name} · {d.country}</span>}
              </Reveal>
            </div>
          );
        })}
      </section>
    );
  }

  const m = img("mountains"), d = img("deserts"), o = img("oceans");
  const src = (x?: { image: string | null }) => (near && x?.image ? x.image : undefined);
  return (
    <section id="earth" ref={ref} aria-label="The many faces of Earth" className="relative" style={{ height: "330vh" }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-[#040605]">
        {/* scene 1: mountains, slow forward camera */}
        <motion.div className="absolute inset-0 will-change-transform" style={{ scale: mScale }}>
          {src(m) && <img src={src(m)} alt={`${m!.name}, ${m!.country}`} className="w-full h-full object-cover" decoding="async" />}
        </motion.div>
        {/* scene 2: deserts, masked in from the right, horizontal camera */}
        <motion.div className="absolute inset-0 overflow-hidden will-change-transform" style={{ x: dOuter }}>
          <motion.div className="absolute inset-0 will-change-transform" style={{ x: dInner }}>
            <motion.div className="absolute inset-[-8%] will-change-transform" style={{ x: dX }}>
              {src(d) && <img src={src(d)} alt={`${d!.name}, ${d!.country}`} className="w-full h-full object-cover" decoding="async" />}
            </motion.div>
          </motion.div>
        </motion.div>
        {/* scene 3: oceans, masked up from below, downward camera */}
        <motion.div className="absolute inset-0 overflow-hidden will-change-transform" style={{ y: oOuter }}>
          <motion.div className="absolute inset-0 will-change-transform" style={{ y: oInner }}>
            <motion.div className="absolute inset-[-7%] will-change-transform" style={{ y: oY }}>
              {src(o) && <img src={src(o)} alt={`${o!.name}, ${o!.country}`} className="w-full h-full object-cover" decoding="async" />}
            </motion.div>
          </motion.div>
        </motion.div>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_11_9/.6)_0%,rgb(8_11_9/.15)_55%,rgb(8_11_9/0)_75%),linear-gradient(to_top,rgb(8_11_9/.55),transparent_35%)]" />
        {/* scene 4: darkness, then Earth */}
        <motion.div aria-hidden className="absolute inset-0 bg-[#040605]" style={{ opacity: dark }} />
        <motion.div className="absolute inset-0 grid place-items-center md:justify-items-end md:pr-[17vw]" style={{ opacity: eOpacity }}>
          <div aria-hidden className="absolute inset-0 opacity-[.12]" style={{ backgroundImage: "url(/globe/night-sky.png)", backgroundSize: "cover" }} />
          <motion.div className="will-change-transform" style={{ scale: eScale }}><Earth size="min(62vh,560px)" tx={eTex} /></motion.div>
        </motion.div>

        {SCENES.map((sc, k) => <SceneText key={sc.key} p={p} k={k}>{sc.text}</SceneText>)}

        {/* header, credit, chapters, progress */}
        <div className="absolute top-[100px] left-0 right-0 wrap flex justify-between items-start pointer-events-none">
          <span className="eyebrow eyebrow-gold">The many faces of Earth</span>
        </div>
        <div className="absolute bottom-10 left-0 right-0 wrap flex items-end justify-between gap-6">
          <AnimatePresence mode="wait">
            <motion.span key={active} className="meta !text-fg/70" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .4 }}>
              {active < 3 ? (() => { const x = [m, d, o][active]; return x ? <Link to={`/destination/${x.id}`} className="pointer-events-auto hover:text-gold">{x.name} · {x.country} · {fmtCoord(x.lat, x.lon)}</Link> : null; })()
                : "Earth · NASA Blue Marble"}
            </motion.span>
          </AnimatePresence>
        </div>
        <nav aria-label="Story chapters" className="story-chapters absolute right-[var(--pad)] top-1/2 -translate-y-1/2 hidden md:grid gap-1">
          {SCENES.map((sc, k) => (
            <a key={sc.key} href="#earth" aria-current={active === k ? "true" : undefined} onClick={e => { e.preventDefault(); jump(k); }}>
              <span className="mono">{sc.n}</span> — {sc.label}
            </a>
          ))}
        </nav>
        <div aria-hidden className="absolute left-0 right-0 bottom-0 h-px bg-fg/10"><motion.div className="h-full bg-gold origin-left" style={{ scaleX: bar }} /></div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 04 nature: asymmetric bento */
function Tile({ c, k, className, big }: { c: HomeData["categories"][number]; k: number; className: string; big?: boolean }) {
  return (
    <MaskReveal className={`${className} rounded-[12px] overflow-hidden`} delay={k * DUR.stagger}>
      <Link to={`/explore?tags=${c.tags.join(",")}&group=${encodeURIComponent(c.label)}`} className="bento group" aria-label={`${c.label}, ${c.count} destinations`}>
        <Img src={c.image} full={big} className="absolute inset-0 w-full h-full" sizes={big ? "(max-width: 1024px) 100vw, 58vw" : "(max-width: 1024px) 100vw, 34vw"} alt={c.place ? `${c.place}` : ""} />
        <div className="scrim scrim-strong" />
        <span className="idx absolute top-5 left-6 mono text-xs text-fg/80">{String(k + 1).padStart(2, "0")}</span>
        {c.place && <span className="absolute top-5 right-6 meta !text-fg/70 [text-shadow:0_1px_10px_rgb(0_0_0/.7)]">{c.place}</span>}
        <div className="absolute inset-x-0 bottom-0 p-6 md:p-7 flex items-end justify-between gap-4">
          <div className="grid gap-1">
            <h3 className={`display ${big ? "text-[clamp(48px,5vw,76px)]" : "text-[clamp(36px,3vw,46px)]"}`}>{c.label}</h3>
            <span className="blurb"><p className="text-sm text-fg/80 max-w-[36ch]">{c.blurb}</p></span>
            <p className="mono text-sm text-fg/75 mt-1">{c.count} destinations</p>
          </div>
          <span className="arr grid place-items-center w-11 h-11 shrink-0 rounded-md border border-fg/30 text-fg"><ArrowUpRight width={18} height={18} /></span>
        </div>
      </Link>
    </MaskReveal>
  );
}

function Categories({ items }: { items: HomeData["categories"] }) {
  const by = (k: string) => items.find(c => c.key === k);
  const order = ["mountain", "desert", "waterfall", "lake", "forest", "coast"].map(by);
  if (order.some(x => !x)) return null;
  const [mo, de, wa, la, fo, co] = order as HomeData["categories"];
  return (
    <section id="nature" className="section relative">
      <Topo seed={2} opacity={0.04} className="text-fg" />
      <div className="wrap relative">
        <SectionHead index="01" label="Explore by nature" title="Nature has no limits." />
        <div className="grid gap-5 lg:gap-6">
          <div className="grid gap-5 lg:gap-6 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[268px_268px]">
            <Tile c={mo} k={0} big className="sm:col-span-2 lg:col-span-7 lg:row-span-2 h-[380px] lg:h-auto" />
            <Tile c={de} k={1} className="lg:col-span-5 h-[268px]" />
            <Tile c={wa} k={2} className="lg:col-span-5 h-[268px]" />
          </div>
          <div className="grid gap-5 lg:gap-6 sm:grid-cols-2 lg:grid-cols-12">
            <Tile c={la} k={3} className="lg:col-span-4 h-[300px] lg:h-[380px]" />
            <Tile c={fo} k={4} className="lg:col-span-4 h-[300px] lg:h-[380px]" />
            <Tile c={co} k={5} className="sm:col-span-2 lg:col-span-4 h-[300px] lg:h-[380px]" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 06 globe showcase */
/** Places holding more than one record share a single annotation (e.g. "Highest · Westernmost"). */
function mergeExtremes(ext: Extreme[]) {
  const out: (Extreme & { ks: string[] })[] = [];
  ext.forEach(e => {
    const hit = out.find(o => o.id === e.id);
    if (hit) { hit.ks.push(e.k); if (e.v != null) hit.v = e.v; } else out.push({ ...e, ks: [e.k] });
  });
  return out;
}

function GlobeShowcase({ data }: { data: HomeData }) {
  const ref = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { lite } = useLite();
  const near = useInView(ref, { margin: "600px 0px 600px 0px" });
  const visible = useInView(ref, { margin: "0px" });
  const [size, setSize] = useState(680);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const on = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const lg = w >= 1100;
      setWide(lg && !lite);
      setSize(Math.round(lg && !lite ? Math.max(460, Math.min(740, h * 0.8, w - 560)) : Math.min(w - 40, 440)));
    };
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [lite]);

  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const scale = useTransform(p, [0.12, 0.52], wide ? [0.65, 1] : [1, 1]);
  const annoIn = useTransform(p, [0.6, 0.72], [0, 1]);
  const headOpacity = useTransform(p, [0.66, 0.8], wide ? [0.2, 1] : [1, 1]);
  const headY = useTransform(p, [0.66, 0.8], wide ? [18, 0] : [0, 0]);
  const [shown, setShown] = useState(wide ? 0 : data.points.length);
  useMotionValueEvent(p, "change", v => {
    if (!wide) return;
    const n = Math.round(Math.min(1, Math.max(0, (v - 0.4) / 0.2)) * data.points.length / 5) * 5;
    setShown(prev => (n > prev ? Math.min(n, data.points.length) : prev));
  });
  useEffect(() => { if (!wide) setShown(data.points.length); }, [wide, data.points.length]);

  const notes = useMemo(() => mergeExtremes(data.extremes), [data.extremes]);
  const highlight = useMemo(() => notes.map(n => ({ id: n.id, lat: n.lat, lon: n.lon })), [notes]);
  const globe = useRef<GlobeMethods | null>(null);
  const onGlobe = useCallback((g: GlobeMethods) => { globe.current = g; }, []);
  const coordEl = useRef<HTMLSpanElement>(null);
  const labelEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const dotEls = useRef<(HTMLSpanElement | null)[]>([]);
  const lineEls = useRef<(SVGLineElement | null)[]>([]);

  // projects every annotation onto the rotating globe each frame while the section is on screen
  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const rad = Math.PI / 180;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const g = globe.current, st = stage.current;
      if (!g || !st) return;
      const pov = g.pointOfView();
      if (coordEl.current) coordEl.current.textContent = `${fmtCoord(pov.lat, ((pov.lng + 540) % 360) - 180)}`;
      if (!wide) return;
      const W = st.clientWidth, H = st.clientHeight, s = scale.get(), k = annoIn.get();
      const centre = g.getScreenCoords(pov.lat, pov.lng);
      const limb = g.getScreenCoords(pov.lat - 89.9, pov.lng);
      const R = Math.abs(limb.y - centre.y) * s || size * 0.38 * s;
      const pts = notes.map((n, idx) => {
        const c = g.getScreenCoords(n.lat, n.lon);
        const cos = Math.sin(n.lat * rad) * Math.sin(pov.lat * rad) + Math.cos(n.lat * rad) * Math.cos(pov.lat * rad) * Math.cos((n.lon - pov.lng) * rad);
        const vis = Math.min(1, Math.max(0, (cos - 0.12) / 0.18)); // fades out before the point goes behind the planet
        return { idx, x: W / 2 + (c.x - size / 2) * s, y: H / 2 + (c.y - size / 2) * s, vis };
      });
      // labels sit in the gutters beside the planet; on each side they are spaced so they never overlap
      (["l", "r"] as const).forEach(side => {
        const group = pts.filter(q => q.vis > 0 && (side === "l" ? q.x < W / 2 : q.x >= W / 2)).sort((a, b) => a.y - b.y);
        // keep labels clear of the heading (bottom left) and the coordinate readout (bottom right)
        const minY = 120, maxY = H - (side === "l" ? 360 : 190);
        const ys = group.map(q => q.y);
        for (let j = 0; j < ys.length; j++) ys[j] = Math.max(ys[j], minY, j ? ys[j - 1] + 74 : -Infinity);
        for (let j = ys.length - 1; j >= 0; j--) ys[j] = Math.min(ys[j], j === ys.length - 1 ? maxY : ys[j + 1] - 74);
        group.forEach((q, j) => { (q as typeof q & { ly: number }).ly = ys[j]; });
      });
      pts.forEach(q => {
        const lab = labelEls.current[q.idx], dot = dotEls.current[q.idx], ln = lineEls.current[q.idx];
        if (!lab || !dot || !ln) return;
        const left = q.x < W / 2, ly = (q as typeof q & { ly?: number }).ly ?? q.y;
        const lx = left ? W / 2 - R - 34 : W / 2 + R + 34;
        const o = String(q.vis * k);
        dot.style.transform = `translate(${q.x - 4}px, ${q.y - 4}px)`; dot.style.opacity = o;
        lab.style.transform = `translate(${left ? lx - lab.offsetWidth : lx}px, ${ly - 22}px)`; lab.style.opacity = o;
        lab.style.textAlign = left ? "right" : "left";
        lab.style.pointerEvents = q.vis * k > 0.5 ? "auto" : "none";
        ln.setAttribute("x1", String(q.x)); ln.setAttribute("y1", String(q.y)); ln.setAttribute("x2", String(lx)); ln.setAttribute("y2", String(ly)); ln.style.opacity = String(q.vis * k * 0.7);
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, wide, notes, size, scale, annoIn]);

  return (
    <section id="globe" ref={ref} className="relative bg-[#040605] overflow-clip" style={{ height: wide ? "210vh" : "auto" }} aria-label="Interactive globe">
      <div className={wide ? "sticky top-0 h-[100svh]" : "relative pt-24 pb-16"}>
        <div aria-hidden className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: "url(/globe/night-sky.png)", backgroundSize: "cover" }} />
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-bg to-transparent pointer-events-none z-10" />
        <div ref={stage} className={`relative ${wide ? "h-full" : ""}`}>
          {/* heading: becomes prominent in the last phase */}
          <motion.div className={`${wide ? "absolute left-[var(--pad)] bottom-14 z-20 max-w-[380px]" : "wrap relative z-20 text-center"} grid gap-5 ${wide ? "" : "justify-items-center mb-8"}`} style={{ opacity: headOpacity, y: headY }}>
            <span className="eyebrow eyebrow-gold tracking-[.4em]">03 / One planet.</span>
            <h2 className="display text-[clamp(48px,5vw,84px)]">Endless discoveries.</h2>
            <p className="text-fg-2 max-w-sm">{data.points.length} places plotted at their recorded coordinates. Labels mark the extremes of the catalogue.</p>
            <div className={`flex flex-wrap gap-3 ${wide ? "" : "justify-center"}`}>
              <Link to="/globe" className="btn btn-gold">Open interactive globe <ArrowUpRight width={16} height={16} /></Link>
              <Link to="/globe?journey=world" className="btn btn-outline-light">Start a journey</Link>
            </div>
          </motion.div>

          {/* the planet */}
          <div className={wide ? "absolute inset-0 grid place-items-center" : "relative grid place-items-center"}>
            <motion.div className="relative" style={{ width: size, height: size, scale }}>
              <svg aria-hidden className="absolute inset-[-14%] w-[128%] h-[128%] text-fg pointer-events-none" viewBox="0 0 100 100">
                <ellipse cx="50" cy="50" rx="49" ry="17" fill="none" stroke="currentColor" strokeWidth=".12" opacity=".14" transform="rotate(-18 50 50)" />
                <ellipse cx="50" cy="50" rx="47" ry="30" fill="none" stroke="currentColor" strokeWidth=".1" opacity=".08" transform="rotate(24 50 50)" strokeDasharray=".6 1.2" />
                <circle cx="50" cy="50" r="49.5" fill="none" stroke="currentColor" strokeWidth=".08" opacity=".1" />
              </svg>
              {near && <Suspense fallback={null}><HomeGlobe points={data.points} shown={shown} active={visible} size={size} highlight={highlight} onGlobe={onGlobe} /></Suspense>}
            </motion.div>
          </div>

          {/* annotations bound to real coordinates (projected every frame) */}
          {wide && (
            <div className="absolute inset-0 z-10 pointer-events-none">
              <svg aria-hidden className="absolute inset-0 w-full h-full">
                {notes.map((n, k) => <line key={n.id} ref={el => { lineEls.current[k] = el; }} stroke="#DDB77B" strokeWidth=".7" style={{ opacity: 0 }} />)}
              </svg>
              {notes.map((n, k) => (
                <span key={n.id} ref={el => { dotEls.current[k] = el; }} aria-hidden className="absolute left-0 top-0 w-2 h-2 rounded-full bg-gold shadow-[0_0_0_3px_rgb(221_183_123/.25)]" style={{ opacity: 0 }} />
              ))}
              {notes.map((n, k) => (
                <Link key={n.id} ref={el => { labelEls.current[k] = el; }} to={`/destination/${n.id}`} className="absolute left-0 top-0 grid gap-0.5 w-max max-w-[230px] hover:text-gold transition-colors" style={{ opacity: 0 }}>
                  <span className="eyebrow !text-[10px] !text-gold">{n.ks.join(" · ")}</span>
                  <span className="serif text-xl leading-tight">{n.name}</span>
                  <span className="meta">{n.v != null && n.ks.some(x => x === "Highest" || x === "Lowest") ? `${n.v.toLocaleString("en-US")} m at marker · ` : ""}{fmtCoord(n.lat, n.lon)}</span>
                </Link>
              ))}
            </div>
          )}

          {/* coordinate readout of the current view */}
          <div className={`${wide ? "absolute right-[var(--pad)] bottom-14" : "wrap mt-6 text-center"} z-20 grid gap-1 ${wide ? "justify-items-end" : ""}`}>
            <span className="flex items-center gap-2 meta !text-fg-2"><Compass size={18} className="text-gold" /> View centre</span>
            <span ref={coordEl} className="mono text-sm text-fg">—</span>
            <span className="meta">{shown} of {data.points.length} places shown</span>
          </div>
        </div>

        {!wide && (
          <ul className="wrap mt-10 grid gap-3 sm:grid-cols-2">
            {notes.map(n => (
              <li key={n.id}><Link to={`/destination/${n.id}`} className="panel p-4 grid gap-1 hover:border-line-2">
                <span className="eyebrow !text-[10px] !text-gold">{n.ks.join(" · ")}</span>
                <span className="serif text-xl">{n.name}</span>
                <span className="meta">{n.v != null && n.ks.some(x => x === "Highest" || x === "Lowest") ? `${n.v.toLocaleString("en-US")} m at marker · ` : ""}{fmtCoord(n.lat, n.lon)}</span>
              </Link></li>
            ))}
          </ul>
        )}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg to-transparent pointer-events-none" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 04 featured */
function Featured({ d }: { d: B }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce || isMobile() ? ["0%", "0%"] : ["-7%", "7%"]);
  return (
    <section id="today" className="section pt-0 relative">
      <Topo seed={7} opacity={0.045} className="text-gold" />
      <div className="wrap relative grid gap-12 lg:grid-cols-[58fr_42fr] items-center">
        <Reveal>
          <div ref={ref} className="relative">
            <div className="photo aspect-[4/3] lg:aspect-[5/4]">
              <motion.div className="absolute inset-0 -top-[8%] h-[116%]" style={{ y }}>
                <Img src={d.image} full className="w-full h-full" sizes="(max-width: 1024px) 100vw, 58vw" alt={`${d.name}, ${d.country}`} />
              </motion.div>
            </div>
            <div className="absolute -left-2 lg:-left-10 top-8 hidden md:flex flex-col items-center gap-4" aria-hidden>
              <span className="mono text-xs text-gold">02</span>
              <span className="w-px h-16 bg-line-2" />
              <span className="eyebrow [writing-mode:vertical-rl] rotate-180">Destination of the day</span>
            </div>
          </div>
        </Reveal>
        <Reveal delay={.12} className="grid gap-6 lg:pl-8">
          <span className="eyebrow eyebrow-gold">Destination of the day</span>
          <h2 className={`display [overflow-wrap:anywhere] ${d.name.length > 12 ? "text-[clamp(40px,4.4vw,68px)]" : "text-[clamp(48px,6vw,92px)]"}`}>{d.name}</h2>
          <p className="text-fg-2 text-lg -mt-2">{d.country}{d.region ? ` · ${d.region}` : ""}</p>
          {d.description && <p className="text-fg/85 text-lg leading-relaxed max-w-[46ch]">{d.description}</p>}
          <dl className="grid grid-cols-2 gap-6 py-6 border-y border-line max-w-md">
            <div><dt className="eyebrow mb-2">Rating</dt><dd><Rating value={d.avg} count={d.reviews} /></dd></div>
            {d.best_months?.length ? <div><dt className="eyebrow mb-2">Best season</dt><dd className="text-sm">{monthRanges(d.best_months)}</dd></div> : null}
          </dl>
          <Link to={`/destination/${d.id}`} className="btn btn-gold w-fit">Explore destination <ArrowRight width={16} height={16} /></Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 06 hidden gems */
function HiddenTile({ d, big }: { d: B; big?: boolean }) {
  return (
    <Link to={`/destination/${d.id}`} className={`group photo block h-full ${big ? "min-h-[520px] lg:min-h-[680px]" : "min-h-[300px]"}`}>
      <Img src={d.image} className="absolute inset-0 w-full h-full group-hover:scale-[1.04]" sizes={big ? "(max-width: 1024px) 100vw, 60vw" : "(max-width: 1024px) 100vw, 40vw"} full={big} alt="" />
      <div className="scrim scrim-strong" />
      <div className="absolute inset-x-0 bottom-0 p-7 md:p-9 grid gap-2">
        <span className="eyebrow !text-fg/70">{d.country}</span>
        <h3 className={`display ${big ? "text-[clamp(44px,4.6vw,72px)]" : "text-[36px]"}`}>{d.name}</h3>
        {d.description && <p className={`text-fg/75 max-w-[48ch] ${big ? "text-lg" : "text-sm"}`}>{d.description}</p>}
      </div>
    </Link>
  );
}

function Hidden({ items }: { items: B[] }) {
  if (items.length < 3) return null;
  const [a, b, c] = items;
  return (
    <section id="hidden" className="section">
      <div className="wrap">
        <SectionHead index="04" label="Off the beaten path" title="The undiscovered.">
          <Reveal><p className="text-fg-2 max-w-sm">Places with the fewest likes, saves and reviews in ATLAS so far. Go before everyone else does.</p></Reveal>
        </SectionHead>
        <div className="grid gap-6 lg:grid-cols-[60fr_40fr]">
          <MaskReveal className="h-full rounded-[12px] overflow-hidden"><HiddenTile d={a} big /></MaskReveal>
          <div className="grid gap-6 lg:grid-rows-2">
            <Reveal delay={.1} className="h-full"><HiddenTile d={b} /></Reveal>
            <Reveal delay={.2} className="h-full"><HiddenTile d={c} /></Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 07 continents */
function Continents({ items }: { items: HomeData["continents"] }) {
  const track = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [edge, setEdge] = useState({ start: true, end: false });
  const onScroll = () => {
    const t = track.current!;
    const max = t.scrollWidth - t.clientWidth;
    setP(max > 0 ? t.scrollLeft / max : 0);
    setEdge({ start: t.scrollLeft < 8, end: t.scrollLeft > max - 8 });
  };
  const step = (dir: 1 | -1) => {
    const t = track.current!;
    const card = t.querySelector("a") as HTMLElement | null;
    t.scrollBy({ left: dir * ((card?.offsetWidth ?? 400) + 24), behavior: "smooth" });
  };
  useEffect(() => { onScroll(); }, [items.length]);
  return (
    <section id="continents" className="section pt-0">
      <div className="wrap">
        <SectionHead index="05" label="Explore by continent" title="Six continents. One atlas.">
          <div className="flex items-center gap-2">
            <button className="ctl" onClick={() => step(-1)} disabled={edge.start} aria-label="Previous continent"><ChevronLeft /></button>
            <button className="ctl" onClick={() => step(1)} disabled={edge.end} aria-label="Next continent"><ChevronRight /></button>
          </div>
        </SectionHead>
      </div>
      <div ref={track} onScroll={onScroll} tabIndex={0} aria-label="Continents, use the arrow keys to scroll"
        onKeyDown={e => { if (e.key === "ArrowRight") { e.preventDefault(); step(1); } if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } }}
        className="no-scrollbar flex gap-6 overflow-x-auto snap-x snap-mandatory scroll-px-[var(--pad)] px-[var(--pad)] pb-2 focus-visible:outline-none">
        {items.map((c, k) => (
          <Link key={c.name} to={`/explore?continent=${encodeURIComponent(c.name)}`}
            className="group photo snap-start shrink-0 w-[80vw] sm:w-[46vw] lg:w-[calc((min(100vw,1600px)-2*var(--pad)-3*24px)/3.5)] aspect-[3/4]">
            <Img src={c.image} className="absolute inset-0 w-full h-full group-hover:scale-[1.05]" sizes="(max-width: 640px) 80vw, 30vw" alt={c.place ?? ""} />
            <div className="scrim scrim-strong" />
            <span className="absolute top-6 left-7 mono text-xs text-fg/60">{String(k + 1).padStart(2, "0")}</span>
            <div className="absolute inset-x-0 bottom-0 p-7 flex items-end justify-between gap-3">
              <div>
                <h3 className="display text-[40px]">{c.name}</h3>
                <p className="mono text-sm text-fg/70 mt-1">{c.count} destinations</p>
              </div>
              <ArrowUpRight className="text-fg/70 group-hover:text-gold transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1" />
            </div>
          </Link>
        ))}
        <div className="shrink-0 w-px" aria-hidden />
      </div>
      <div className="wrap mt-10">
        <div className="relative h-px bg-line" aria-hidden><motion.div className="absolute left-0 top-0 h-px bg-gold" style={{ width: `${Math.max(12, p * 100)}%` }} /></div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 08 seasons */
const SEASONS = [["spring", "Spring"], ["summer", "Summer"], ["autumn", "Autumn"], ["winter", "Winter"]] as const;
function currentSeason() {
  const m = new Date().getMonth() + 1;
  return m <= 2 || m === 12 ? "winter" : m <= 5 ? "spring" : m <= 8 ? "summer" : "autumn";
}
function Seasons({ data }: { data: HomeData["seasons"] }) {
  const [s, setS] = useState<string>(currentSeason());
  const cur = data[s];
  return (
    <section id="seasons" className="section relative bg-surface/40 border-y border-line overflow-hidden">
      <Topo seed={11} opacity={0.04} className="text-fg" />
      <div className="wrap relative">
        <SectionHead index="06" label="Seasonal discoveries" title={<>Nature changes.<br /><span className="italic text-gold/85">So should your journey.</span></>} />
        <div className="flex flex-wrap items-center justify-between gap-6 mb-12">
          <div className="tabs" role="tablist" aria-label="Season">
            {SEASONS.map(([k, l]) => <button key={k} role="tab" aria-selected={s === k} onClick={() => setS(k)}>{l}</button>)}
          </div>
          <p className="text-sm text-fg-2 max-w-md">Seasons follow the northern-hemisphere calendar, so southern places appear when their own summer comes. {cur?.count ?? 0} places are at their best now.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[0, 1, 2].map(k => {
            const d = cur?.places[k];
            return (
              <div key={k} className="grid gap-5 content-start">
                <div className="photo aspect-[4/5]">
                  <AnimatePresence initial={false}>
                    {d && (
                      <motion.div key={`${s}-${d.id}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .8, ease: "easeInOut" }}>
                        <Link to={`/destination/${d.id}`} className="group block w-full h-full"><Img src={d.image} className="w-full h-full group-hover:scale-[1.04]" alt="" /></Link>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <AnimatePresence mode="wait">
                  {d && (
                    <motion.div key={`${s}-${d.id}-t`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .4, ease: EASE, delay: k * .07 }} className="grid gap-1">
                      <Link to={`/destination/${d.id}`} className="serif text-3xl hover:text-gold transition-colors">{d.name}</Link>
                      <span className="text-fg-2 text-sm">{d.country}{d.lat < 0 ? " · southern hemisphere" : ""}</span>
                      <span className="meta">Best {monthRanges(d.best_months)}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 09 most loved */
function MostLoved({ items }: { items: B[] }) {
  return (
    <section id="loved" className="section">
      <div className="wrap">
        <SectionHead index="07" label="Most loved places" title="Where hearts go.">
          <Reveal><Link to="/rankings" className="btn btn-quiet">View full rankings <ArrowRight width={16} height={16} /></Link></Reveal>
        </SectionHead>
        <div className="grid gap-6 md:grid-cols-3">
          {items.map((d, k) => (
            <Reveal key={d.id} delay={k * .09}>
              <Link to={`/destination/${d.id}`} className="group block">
                <div className="photo aspect-[16/11]">
                  <Img src={d.image} className="absolute inset-0 w-full h-full group-hover:scale-[1.04]" alt="" />
                  <div className="scrim" />
                  <span className="absolute left-5 bottom-1 serif text-[120px] leading-none text-fg/80 select-none">{String(k + 1).padStart(2, "0")}</span>
                </div>
                <div className="mt-5 flex items-start justify-between gap-4">
                  <div><h3 className="serif text-3xl group-hover:text-gold transition-colors">{d.name}</h3><p className="text-fg-2 text-sm mt-1">{d.country}</p></div>
                  <span className="inline-flex items-center gap-1.5 mono text-sm text-fg-2 mt-2"><Heart width={14} height={14} filled className="text-heart" /> {d.likes}</span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ 10 closing */
function Closing({ d }: { d: B }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce || isMobile() ? ["0%", "0%"] : ["-12%", "8%"]);
  return (
    <section ref={ref} className="relative h-[70vh] min-h-[520px] overflow-hidden grain" aria-label="Begin exploring">
      <motion.div className="absolute inset-0 -top-[14%] h-[128%]" style={{ y }}>
        <Img src={d.image} full className="w-full h-full" sizes="100vw" alt={`${d.name}, ${d.country}`} />
      </motion.div>
      <div className="absolute inset-0 bg-bg/55" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-bg to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-bg to-transparent" />
      <div className="relative z-10 h-full grid place-items-center text-center px-6">
        <Reveal className="grid gap-6 justify-items-center">
          <h2 className="display text-[clamp(52px,7.5vw,118px)]">The world is waiting.</h2>
          <p className="text-lg text-fg/80">Go beyond what you know.</p>
          <Link to="/explore" className="btn btn-gold btn-lg mt-2">Begin exploring <ArrowRight width={16} height={16} /></Link>
          <span className="meta !text-fg/55 mt-4">{d.name} · {d.country}</span>
        </Reveal>
      </div>
    </section>
  );
}

const CHAPTERS = [
  { id: "intro", label: "Intro" }, { id: "earth", label: "Many faces" }, { id: "nature", label: "Nature" }, { id: "today", label: "Today" },
  { id: "globe", label: "Globe" }, { id: "hidden", label: "Hidden" }, { id: "continents", label: "Continents" }, { id: "seasons", label: "Seasons" }, { id: "loved", label: "Most loved" },
];

export default function Home() {
  const [data, setData] = useState<HomeData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<HomeData>("/home").then(setData).catch(e => { setErr(e.message); window.dispatchEvent(new Event("atlas:ready")); }); }, []);
  const heroSlides = useMemo(() => data?.hero ?? [], [data]);
  useEffect(() => { if (data && !data.hero.length) window.dispatchEvent(new Event("atlas:ready")); }, [data]);
  if (err) return <div className="wrap pt-40 pb-20 text-center text-fg-2">{err}</div>;
  if (!data) return <div className="h-[100svh] bg-bg" />;
  return (
    <>
      <ChapterNav chapters={CHAPTERS} />
      <Hero slides={heroSlides} />
      <Stats stats={data.stats} />
      <Story scenes={data.story} />
      <Categories items={data.categories} />
      {data.featured && <Featured d={data.featured} />}
      <GlobeShowcase data={data} />
      <Hidden items={data.hidden} />
      <Continents items={data.continents} />
      <Seasons data={data.seasons} />
      <MostLoved items={data.top} />
      {data.closing && <Closing d={data.closing} />}
    </>
  );
}
