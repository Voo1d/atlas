import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { api, fmtCoord, type Dest } from "../api";
import { CategoryIcon, Peak } from "../icons";
import { Compass, DUR, EASE, Topo } from "../motion";

interface Stamp extends Dest { visited_at: string }
interface Achievement { key: string; title: string; rule: string; goal: number; progress: number; earned: boolean; earned_at: string | null }
interface PassportData {
  user: { name: string; created_at: string };
  stamps: Stamp[];
  stats: { destinations: number; destinations_total: number; countries: number; countries_total: number; continents: number; continents_total: number; categories: number; categories_total: number };
  families: { key: string; visited: number }[];
  achievements: Achievement[];
}

/** Stable variation from an id, so a stamp always looks the same but no two neighbours match. */
const hash = (n: number) => { let x = n * 2654435761 % 4294967296; x ^= x >>> 13; return Math.abs(x); };
const SHAPES = ["s-circle", "s-rect", "s-oct", "s-oval"];
const INKS = ["#DDB77B", "#E9E1CC", "#A9C7A6", "#D99A7E", "#9CC3D6"];
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const ACH_ICON: Record<string, string> = { first: "national-park", mountain: "mountain", waterfall: "waterfall", desert: "desert", continents: "island", borders: "trek", world: "coast" };

/** Explorer Passport: everything shown is computed from the user's rows in the visits table. */
export default function Passport() {
  const [p, setP] = useState<PassportData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<PassportData>("/me/passport").then(setP).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="text-fg-3">{err}</p>;
  if (!p) return <div className="h-[520px] rounded-[18px] bg-surface animate-pulse" />;
  const s = p.stats;
  const bars: [string, number, number][] = [
    ["Destinations visited", s.destinations, s.destinations_total], ["Countries", s.countries, s.countries_total],
    ["Continents", s.continents, s.continents_total], ["Natural categories", s.categories, s.categories_total],
  ];
  const issued = new Date(p.user.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

  return (
    <section className="grid gap-8" aria-labelledby="passport-title">
      <div className="grid gap-3">
        <span className="eyebrow eyebrow-gold">Explorer passport</span>
        <h2 id="passport-title" className="display text-5xl">Stamped by where you've been</h2>
        <p className="text-sm text-fg-2 max-w-xl">Mark a place as visited on its page and it is stamped here with the date. Nothing is added automatically.</p>
      </div>

      <motion.div className="passport p-6 md:p-10 grid gap-10" initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: DUR.image, ease: EASE }}>
        <Topo seed={9} opacity={0.07} lines={18} className="text-[#DDB77B]" />
        {/* identity page */}
        <div className="relative grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div className="grid gap-6 content-start">
            <div className="flex items-center gap-3 gold"><Peak width={22} height={22} /><span className="text-[13px] font-semibold tracking-[0.34em]">ATLAS · EXPLORER PASSPORT</span></div>
            <div className="grid gap-1">
              <span className="text-[10px] tracking-[.24em] uppercase opacity-60">Holder</span>
              <span className="serif text-[clamp(36px,4vw,56px)] leading-none">{p.user.name}</span>
              <span className="mono text-xs opacity-60 mt-1">Issued {issued} · No. {String(hash(p.user.name.length * 97 + s.destinations_total)).slice(0, 8)}</span>
            </div>
            <ul className="grid gap-4">
              {bars.map(([l, n, t]) => (
                <li key={l} className="grid gap-2">
                  <div className="flex justify-between text-sm"><span className="opacity-80">{l}</span><span className="mono">{n} / {t}</span></div>
                  <div className="h-[3px] rounded-full bg-[#EFE8D6]/15 overflow-hidden">
                    <motion.div className="h-full bg-[#DDB77B]" initial={{ width: 0 }} whileInView={{ width: `${t ? (n / t) * 100 : 0}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          {/* personal world map: equirectangular, so x = longitude and y = latitude */}
          <div className="grid gap-2 content-start">
            <div className="relative aspect-[2/1] rounded-lg overflow-hidden border border-[#DDB77B]/35 bg-[#0c1711]" role="img" aria-label={`World map with ${p.stamps.length} visited places`}>
              <div className="absolute inset-0 opacity-50 mix-blend-luminosity" style={{ backgroundImage: "url(/globe/earth-night.jpg)", backgroundSize: "100% 100%" }} />
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden>
                {[-60, -30, 0, 30, 60].map(l => <line key={l} x1="0" x2="360" y1={90 - l} y2={90 - l} stroke="#DDB77B" strokeOpacity={l === 0 ? .35 : .14} strokeWidth=".3" vectorEffect="non-scaling-stroke" />)}
                {[-120, -60, 0, 60, 120].map(l => <line key={l} y1="0" y2="180" x1={180 + l} x2={180 + l} stroke="#DDB77B" strokeOpacity=".14" strokeWidth=".3" vectorEffect="non-scaling-stroke" />)}
              </svg>
              {p.stamps.map((d, k) => (
                <Link key={d.id} to={`/destination/${d.id}`} title={`${d.name}, ${d.country}`} aria-label={`${d.name}, ${d.country}`}
                  className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-[#DDB77B] shadow-[0_0_0_3px_rgb(221_183_123/.25),0_0_10px_rgb(221_183_123/.6)] hover:scale-150 transition-transform"
                  style={{ left: `${(d.lon + 180) / 360 * 100}%`, top: `${(90 - d.lat) / 180 * 100}%`, animationDelay: `${k * 80}ms` }} />
              ))}
              <Compass size={22} className="absolute right-2 top-2 text-[#DDB77B]" />
            </div>
            <span className="mono text-[11px] opacity-60">Equirectangular projection · {p.stamps.length} visited {p.stamps.length === 1 ? "place" : "places"}</span>
          </div>
        </div>

        <div className="relative h-px bg-[#DDB77B]/30" aria-hidden />

        {/* stamps */}
        <div className="relative grid gap-5">
          <span className="text-[10px] tracking-[.24em] uppercase opacity-60">Visas and entries</span>
          {p.stamps.length === 0 ? (
            <div className="grid gap-3 justify-items-start">
              <p className="serif text-2xl opacity-90">No stamps yet.</p>
              <Link to="/explore" className="btn btn-sm btn-outline-light">Find a place you've been</Link>
            </div>
          ) : (
            <ul className="grid gap-6 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {p.stamps.map((d, k) => {
                const h = hash(d.id);
                return (
                  <motion.li key={d.id} initial={{ opacity: 0, scale: 1.25 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
                    transition={{ duration: .45, ease: EASE, delay: Math.min(k, 10) * DUR.stagger }}>
                    <Link to={`/destination/${d.id}`} className={`stamp ${SHAPES[h % SHAPES.length]}`}
                      style={{ ["--ink" as string]: INKS[(h >> 3) % INKS.length], ["--rot" as string]: `${(h % 15) - 7}deg` }}>
                      <span className="relative grid gap-1 justify-items-center">
                        <span className="text-[8.5px] tracking-[.22em] uppercase opacity-80 truncate max-w-full">{d.country}</span>
                        <CategoryIcon name={d.category ?? "mountain"} width={26} height={26} strokeWidth={1.3} />
                        <span className="serif text-[15px] leading-tight line-clamp-2">{d.name}</span>
                        <span className="mono text-[9.5px] opacity-80">{fmtDate(d.visited_at)}</span>
                        <span className="mono text-[8px] opacity-60">{fmtCoord(d.lat, d.lon).replace(/(\d+\.\d)\d+/g, "$1")}</span>
                      </span>
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </div>
      </motion.div>

      {/* achievements with transparent rules */}
      <div className="grid gap-5">
        <span className="eyebrow">Achievements</span>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {p.achievements.map((a, i) => (
            <motion.li key={a.key} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: .5, ease: EASE, delay: i * .06 }}
              className={`panel p-5 grid gap-3 ${a.earned ? "border-gold/50" : ""}`}>
              <div className="flex items-center justify-between">
                <span className={`w-10 h-10 rounded-full grid place-items-center border ${a.earned ? "border-gold text-gold bg-gold/10" : "border-line-2 text-fg-3"}`}>
                  <CategoryIcon name={ACH_ICON[a.key] ?? "mountain"} width={18} height={18} strokeWidth={1.4} />
                </span>
                <span className={`text-[10px] font-bold tracking-[.16em] uppercase ${a.earned ? "text-gold" : "text-fg-3"}`}>{a.earned ? "Earned" : `${a.progress} / ${a.goal}`}</span>
              </div>
              <span className="serif text-2xl leading-tight">{a.title}</span>
              <span className="text-sm text-fg-2">{a.rule}</span>
              <div className="h-[3px] rounded-full bg-raised overflow-hidden"><div className="h-full bg-gold transition-[width] duration-700" style={{ width: `${(a.progress / a.goal) * 100}%` }} /></div>
              {a.earned_at && <span className="meta">Earned {fmtDate(a.earned_at)}</span>}
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

