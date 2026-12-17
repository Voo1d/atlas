import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, type Collection, type Dest } from "../api";
import { useAuth } from "../auth";
import { CountUp, Img, Reveal } from "../components";
import { Cover } from "./Saved";
import Passport from "./Passport";

interface Profile {
  user: { id: number; name: string; email: string; role: string; created_at: string };
  stats: { saved: number; visited: number; likes: number; reviews: number; collections: number; suggested: number; published: number; countries: number; continents: number; countries_total: number; continents_total: number };
  countries: string[]; continents: string[];
  achievements: { key: string; title: string; detail: string; earned: boolean }[];
}

export default function Profile() {
  const { user } = useAuth();
  const [p, setP] = useState<Profile | null>(null);
  const [visited, setVisited] = useState<Dest[]>([]);
  const [cols, setCols] = useState<Collection[]>([]);
  useEffect(() => {
    if (!user) return;
    Promise.all([api<Profile>("/me/profile"), api<Dest[]>("/me/visited"), api<Collection[]>("/me/collections")]).then(([a, b, c]) => { setP(a); setVisited(b); setCols(c); });
  }, [user]);
  if (!user) return <Navigate to="/login" />;
  if (!p) return <div className="wrap pt-24"><div className="h-64 rounded-xl bg-surface animate-pulse" /></div>;

  const s = p.stats;
  const since = new Date(p.user.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className="wrap pt-16 pb-28 grid gap-20">
      <Reveal className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex items-center gap-6">
          <span className="w-24 h-24 rounded-full bg-forest grid place-items-center serif text-4xl">{p.user.name.split(" ").map(x => x[0]).slice(0, 2).join("")}</span>
          <div className="grid gap-2">
            <h1 className="display text-[clamp(48px,6vw,84px)]">{p.user.name}</h1>
            <p className="text-fg-2">{p.user.email} · <span className="capitalize">{p.user.role}</span> · member since {since}</p>
          </div>
        </div>
        <div className="flex gap-3"><Link to="/saved" className="btn">Your world</Link><Link to="/suggest" className="btn btn-gold">Suggest a place</Link></div>
      </Reveal>

      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border-y border-line">
        {([[s.saved, "Saved"], [s.visited, "Visited"], [s.countries, "Countries"], [s.reviews, "Reviews"], [s.collections, "Collections"], [s.published, "Places published"]] as [number, string][]).map(([n, l], k) => (
          <div key={l} className={`py-8 px-2 md:px-6 border-line ${k ? "xl:border-l" : ""} ${k % 2 ? "border-l md:border-l-0" : ""} ${k % 3 ? "md:border-l" : ""} ${k > 1 ? "border-t md:border-t-0" : ""} ${k > 2 ? "md:border-t xl:border-t-0" : ""}`}>
            <CountUp to={n} className="mono block text-[40px] leading-none" /><span className="eyebrow block mt-3">{l}</span>
          </div>
        ))}
      </section>

      <Passport />

      <section className="grid gap-10">
        <div className="flex items-end justify-between gap-4"><div className="grid gap-3"><span className="eyebrow eyebrow-gold">Collections</span><h2 className="display text-5xl">Saved collections</h2></div><Link to="/saved?tab=collections" className="btn btn-sm">Manage</Link></div>
        {cols.length === 0 ? <p className="text-fg-3">No collections yet.</p> : (
          <div className="grid gap-6 grid-cols-2 lg:grid-cols-4">
            {cols.map(c => (
              <Link key={c.id} to="/saved?tab=collections" className="photo aspect-square block"><Cover urls={c.covers} /><div className="scrim" />
                <div className="absolute inset-x-0 bottom-0 p-5"><h3 className="serif text-2xl">{c.name}</h3><p className="mono text-sm text-fg/70">{c.items.length} places</p></div></Link>
            ))}
          </div>
        )}
      </section>

      {visited.length > 0 && (
        <section className="grid gap-8">
          <div className="grid gap-3"><span className="eyebrow eyebrow-gold">Visited</span><h2 className="display text-5xl">Places you've been</h2></div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
            {visited.map(d => (
              <Link key={d.id} to={`/destination/${d.id}`} className="group shrink-0 w-56 grid gap-3">
                <span className="photo block aspect-[4/5]"><Img src={d.image} className="absolute inset-0 w-full h-full group-hover:scale-105" sizes="224px" /></span>
                <span><span className="serif text-xl block">{d.name}</span><span className="text-sm text-fg-2">{d.country}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
