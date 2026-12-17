import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, thumb } from "../api";
import { Img, Reveal } from "../components";

interface Credit { id: number; name: string; url: string; credit: string; license: string; source: string }

/** Attribution for every photograph shown in ATLAS (required by the CC licences). */
export default function Credits() {
  const [rows, setRows] = useState<Credit[]>([]);
  useEffect(() => { api<Credit[]>("/credits").then(setRows); }, []);
  const byPlace = useMemo(() => {
    const m = new Map<number, { name: string; items: Credit[] }>();
    rows.forEach(r => { if (!m.has(r.id)) m.set(r.id, { name: r.name, items: [] }); m.get(r.id)!.items.push(r); });
    return [...m.entries()];
  }, [rows]);
  return (
    <div className="wrap pt-16 pb-28 grid gap-12">
      <Reveal className="grid gap-4 max-w-3xl">
        <span className="eyebrow eyebrow-gold">Photo credits</span>
        <h1 className="display text-[clamp(48px,6vw,88px)]">The photographers.</h1>
        <p className="text-fg-2 text-lg">Every destination photograph comes from Wikimedia Commons and is used under the licence its author chose. {rows.length} photographs, {byPlace.length} places.</p>
      </Reveal>
      <ul className="grid gap-x-12 md:grid-cols-2 border-t border-line">
        {byPlace.map(([id, g]) => (
          <li key={id} className="py-5 border-b border-line grid grid-cols-[72px_1fr] gap-5">
            <Link to={`/destination/${id}`} className="block aspect-square rounded-md overflow-hidden"><Img src={thumb(g.items[0].url)} className="w-full h-full" sizes="72px" alt="" /></Link>
            <div className="grid gap-1.5 min-w-0">
              <Link to={`/destination/${id}`} className="serif text-2xl hover:text-gold transition-colors">{g.name}</Link>
              {g.items.map((c, k) => (
                <p key={k} className="text-xs text-fg-2 truncate">{k + 1}. {c.credit} · {c.license} · <a href={c.source} target="_blank" rel="noreferrer" className="link">source</a></p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
