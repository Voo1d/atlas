import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { MapView, useToast } from "../components";
import { Pin } from "../icons";

export default function Suggest() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { toast, el } = useToast();
  const [f, setF] = useState({ name: "", country: "", region: "", description: "", tags: "", images: "" });
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const points = useMemo(() => (pos ? [{ id: 0, name: f.name || "New place", lat: pos.lat, lon: pos.lon }] : []), [pos, f.name]);
  if (!user) return <Navigate to="/login" />;
  const isAdmin = user.role === "admin";
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pos) { toast("Click the map to choose where the place is", false); return; }
    setBusy(true);
    try {
      const r = await api<{ id: number; status: string }>("/destinations", { body: {
        ...f, lat: pos.lat, lon: pos.lon,
        tags: f.tags.split(",").map(s => s.trim()).filter(Boolean),
        images: f.images.split("\n").map(s => s.trim()).filter(Boolean),
      } });
      if (r.status === "approved") { toast("Published"); setTimeout(() => nav(`/destination/${r.id}`), 700); }
      else { toast("Sent. A moderator will review it"); setTimeout(() => nav("/saved"), 900); }
    } catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  };

  return (
    <div className="wrap pt-14 pb-28 grid gap-10">
      {el}
      <div className="grid gap-3 max-w-2xl">
        <h1 className="display text-5xl sm:text-6xl">Suggest a place</h1>
        <p className="text-fg-2 text-lg">
          {isAdmin ? "As an administrator, your place is published right away." : "Know somewhere extraordinary? Add it here. It stays private until a moderator approves it."}
        </p>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
        <form onSubmit={submit} className="panel p-6 sm:p-8 grid gap-5">
          <label className="field">Name
            <input className="input" required value={f.name} onChange={e => set("name", e.target.value)} />
          </label>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="field">Country<input className="input" required value={f.country} onChange={e => set("country", e.target.value)} /></label>
            <label className="field">Region<input className="input" value={f.region} onChange={e => set("region", e.target.value)} /></label>
          </div>
          <label className="field">What makes it extraordinary?
            <textarea className="input" rows={4} value={f.description} onChange={e => set("description", e.target.value)} />
          </label>
          <div className="field">Location
            <div className={`input !h-auto py-3 flex items-center gap-3 ${pos ? "" : "!text-fg-3"}`}>
              <Pin width={16} height={16} className={pos ? "text-sun" : ""} />
              {pos ? <span className="mono">{pos.lat.toFixed(5)}, {pos.lon.toFixed(5)}</span> : <span>Click the map to set the location</span>}
            </div>
          </div>
          <label className="field">Tags, separated by commas
            <input className="input" placeholder="lake, trek, national-park" value={f.tags} onChange={e => set("tags", e.target.value)} />
          </label>
          <label className="field">Photo links, one per line
            <textarea className="input" rows={3} value={f.images} onChange={e => set("images", e.target.value)} />
          </label>
          <button className="btn btn-primary btn-lg justify-self-start" disabled={busy || !pos}>
            {busy ? "Sending" : isAdmin ? "Publish place" : "Suggest for review"}
          </button>
        </form>
        <div className="grid gap-3 lg:sticky lg:top-24">
          <MapView points={points} height={560} highlight={[0]} fit={false} keepView
            onMapClick={(lat, lon) => setPos({ lat: +lat.toFixed(6), lon: +lon.toFixed(6) })} className="cursor-crosshair" />
          <p className="text-sm text-fg-3">{pos ? "Click again to move the pin." : "Zoom in and click exactly where the place is."}</p>
        </div>
      </div>
    </div>
  );
}
