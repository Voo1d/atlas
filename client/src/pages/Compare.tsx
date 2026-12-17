import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { api, fmtCoord, label, monthRanges, type Dest } from "../api";
import { useCompare } from "../compare";
import { EASE, Img, Stars } from "../components";
import { ArrowUpRight, Close } from "../icons";
import { Graticule } from "../motion";

interface Res { places: Dest[]; distances: { a: number; b: number; km: number }[] }

/** Side-by-side comparison of up to three places. Missing values are shown as missing, never estimated. */
export default function Compare() {
  const [sp] = useSearchParams();
  const cmp = useCompare();
  const ids = sp.get("ids") ?? cmp.items.map(x => x.id).join(",");
  const [r, setR] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { if (ids) api<Res>(`/compare?ids=${ids}`).then(setR).catch(e => setErr(e.message)); else setR({ places: [], distances: [] }); }, [ids]);

  if (err) return <div className="wrap py-32 text-center text-fg-2">{err}</div>;
  if (!r) return <div className="wrap pt-20"><div className="h-96 rounded-xl bg-surface animate-pulse" /></div>;
  const P = r.places;
  if (P.length < 2) return (
    <div className="wrap py-32 grid gap-5 justify-items-center text-center">
      <h1 className="display text-5xl">Pick two or three places.</h1>
      <p className="text-fg-2 max-w-md">Use the compare button on any destination card in Explore, then open the tray at the bottom of the screen.</p>
      <Link to="/explore" className="btn btn-gold">Go to Explore</Link>
    </div>
  );

  const NA = <span className="text-fg-3">Not recorded</span>;
  /** Marks the largest numeric value in a row (only when the values actually differ). */
  const best = (vals: (number | null | undefined)[]) => {
    const nums = vals.filter((v): v is number => v != null);
    if (nums.length < 2 || Math.max(...nums) === Math.min(...nums)) return -1;
    return vals.indexOf(Math.max(...nums));
  };
  const same = (vals: string[]) => vals.every(v => v === vals[0]);
  const rows: { k: string; vals: React.ReactNode[]; hi?: number; note?: string; dim?: boolean }[] = [
    { k: "Country", vals: P.map(d => d.country), dim: same(P.map(d => d.country)) },
    { k: "Region", vals: P.map(d => d.region ?? NA) },
    { k: "Continent", vals: P.map(d => d.continent ?? NA), dim: same(P.map(d => d.continent ?? "")) },
    { k: "Category", vals: P.map(d => (d.category ? label(d.category) : NA)), dim: same(P.map(d => d.category ?? "")) },
    { k: "Rating", vals: P.map(d => (d.reviews ? <span className="inline-flex items-center gap-2"><Stars value={d.avg} size={13} /><span className="mono">{d.avg.toFixed(1)}</span></span> : <span className="text-fg-3">No reviews yet</span>)), hi: best(P.map(d => (d.reviews ? d.avg : null))) },
    { k: "Reviews", vals: P.map(d => <span className="mono">{d.reviews}</span>), hi: best(P.map(d => d.reviews)) },
    { k: "Likes", vals: P.map(d => <span className="mono">{d.likes}</span>), hi: best(P.map(d => d.likes)) },
    { k: "Elevation at marker", vals: P.map(d => (d.elevation_m != null ? <span className="mono">{d.elevation_m.toLocaleString("en-US")} m</span> : NA)), hi: best(P.map(d => d.elevation_m)), note: "Sampled from a digital elevation model at the place's marker, not a summit height." },
    { k: "Best season", vals: P.map(d => (d.best_months?.length ? monthRanges(d.best_months) : NA)) },
    { k: "Coordinates", vals: P.map(d => <span className="mono text-[13px]">{fmtCoord(d.lat, d.lon)}</span>) },
  ];
  const name = (id: number) => P.find(d => d.id === id)?.name ?? "";

  return (
    <div className="relative">
      <Graticule opacity={0.04} className="text-fg" />
      <div className="wrap relative pt-12 pb-28 grid gap-12">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div className="grid gap-3">
            <span className="eyebrow eyebrow-gold">Comparison · {P.length} places</span>
            <h1 className="display text-[clamp(40px,5vw,72px)]">Side by side.</h1>
          </div>
          <button className="btn btn-quiet btn-sm" onClick={cmp.clear}>Clear selection</button>
        </header>

        <div className="overflow-x-auto -mx-[var(--pad)] px-[var(--pad)]">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">Comparison of {P.map(d => d.name).join(", ")}</caption>
            <thead>
              <tr>
                <th className="w-[190px]" />
                {P.map((d, k) => (
                  <th key={d.id} scope="col" className="text-left align-top pb-6 px-3 font-normal">
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, ease: EASE, delay: k * .08 }} className="grid gap-4">
                      <div className="photo aspect-[4/3]">
                        <Img src={d.image} className="absolute inset-0 w-full h-full" alt={`${d.name}, ${d.country}`} sizes="(max-width: 1024px) 50vw, 30vw" />
                        {cmp.has(d.id) && <button className="icon-btn absolute top-3 right-3" onClick={() => cmp.remove(d.id)} aria-label={`Remove ${d.name} from comparison`}><Close width={14} height={14} /></button>}
                      </div>
                      <Link to={`/destination/${d.id}`} className="group flex items-start justify-between gap-3">
                        <span className="serif text-3xl leading-tight group-hover:text-gold transition-colors">{d.name}</span>
                        <ArrowUpRight className="mt-2 shrink-0 text-fg-2 group-hover:text-gold" width={16} height={16} />
                      </Link>
                    </motion.div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.k} className="border-t border-line">
                  <th scope="row" className="text-left align-top py-4 pr-4 font-normal">
                    <span className="eyebrow !text-[10.5px]">{row.k}</span>
                    {row.note && <p className="text-[11px] text-fg-3 mt-1 leading-snug max-w-[24ch]">{row.note}</p>}
                  </th>
                  {row.vals.map((v, k) => (
                    <td key={k} className={`align-top py-4 px-3 ${row.dim ? "text-fg-2" : "text-fg"}`}>
                      <span className={row.hi === k ? "inline-flex items-center gap-2" : ""}>
                        {v}{row.hi === k && <span className="text-[10px] font-bold tracking-[.14em] uppercase text-gold">Highest</span>}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="grid gap-5">
          <div className="grid gap-2">
            <span className="eyebrow eyebrow-gold">Distances</span>
            <p className="text-sm text-fg-2">Great-circle distance between the markers (haversine formula, Earth radius 6,371 km).</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {r.distances.map(x => (
              <li key={`${x.a}-${x.b}`} className="panel p-5 grid gap-2">
                <span className="text-sm text-fg-2">{name(x.a)} <span className="text-fg-3">to</span> {name(x.b)}</span>
                <span className="mono text-2xl">{x.km.toLocaleString("en-US")} km</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
