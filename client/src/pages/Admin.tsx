import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Img, MapView, useToast } from "../components";
import { Check, Close, Pin } from "../icons";

interface P { id: number; name: string; country: string; region: string; description: string; lat: number; lon: number; submitted_by: string; image: string | null; created_at: string }

export default function Admin() {
  const { user } = useAuth();
  const [items, setItems] = useState<P[]>([]);
  const [stats, setStats] = useState<{ status: string; n: number }[]>([]);
  const { toast, el } = useToast();
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api("/admin/pending"), api("/admin/stats")]);
    setItems(a); setStats(b);
  }, []);
  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);
  if (user?.role !== "admin") return <Navigate to="/" />;

  const act = async (id: number, a: "approve" | "reject") => {
    await api(`/admin/destinations/${id}/${a}`, { method: "POST", body: {} });
    toast(a === "approve" ? "Approved. The place is now public" : "Rejected"); load();
  };
  const n = (s: string) => stats.find(x => x.status === s)?.n ?? 0;

  return (
    <div className="wrap pt-14 pb-28 grid gap-10">
      {el}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="grid gap-3">
          <h1 className="display text-5xl sm:text-6xl">Moderation</h1>
          <p className="text-fg-2 text-lg">New places wait here until you approve or reject them.</p>
        </div>
        <dl className="flex flex-wrap gap-3">
          {(["pending", "approved", "rejected"] as const).map(s => (
            <div key={s} className="panel px-5 py-4 min-w-32 grid gap-1">
              <dt><span className={`status status-${s}`}>{s}</span></dt>
              <dd className="display text-4xl">{n(s)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {items.length === 0 && <div className="panel p-12 text-center text-fg-2">The queue is empty. Every submission has been reviewed.</div>}
      <ul className="grid gap-5">
        {items.map((p, i) => (
          <li key={p.id} className="panel p-3 grid gap-5 md:grid-cols-[280px_1fr_280px] rise" style={{ animationDelay: `${i * 50}ms` }}>
            <div className="aspect-[4/3] rounded-2xl overflow-hidden relative"><Img src={p.image} className="absolute inset-0 w-full h-full" /></div>
            <div className="grid gap-3 content-center py-2">
              <h2 className="text-3xl">{p.name}</h2>
              <p className="text-fg-2 flex items-center gap-1.5"><Pin width={15} height={15} /> {p.country}{p.region ? `, ${p.region}` : ""}</p>
              <p className="max-w-[60ch]">{p.description}</p>
              <p className="meta">Submitted by {p.submitted_by}</p>
              <div className="flex gap-2 mt-2">
                <button className="btn btn-primary" onClick={() => act(p.id, "approve")}><Check width={16} height={16} /> Approve</button>
                <button className="btn btn-danger" onClick={() => act(p.id, "reject")}><Close width={16} height={16} /> Reject</button>
              </div>
            </div>
            <MapView points={[{ id: p.id, name: p.name, lat: p.lat, lon: p.lon }]} height={210} zoom={5} className="!rounded-2xl" />
          </li>
        ))}
      </ul>
    </div>
  );
}
