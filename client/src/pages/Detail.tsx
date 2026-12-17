import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { api, fmtCoord, label, monthRanges, thumb, type Detail as D } from "../api";
import { useAuth } from "../auth";
import { DestCard, EASE, Img, MapView, Rating, Reveal, Stars, useToast, useToggle } from "../components";
import { ArrowUpRight, Bookmark, ChevronLeft, ChevronRight, Close, Expand, Flag, Heart, Share, Star } from "../icons";
import { CompareButton } from "../compare";
import Immersive from "./Immersive";

function Lightbox({ photos, start, name, onClose }: { photos: D["photos"]; start: number; name: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const n = photos.length;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI(x => (x + 1) % n);
      if (e.key === "ArrowLeft") setI(x => (x - 1 + n) % n);
    };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [n, onClose]);
  const p = photos[i];
  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`${name} photos`} className="fixed inset-0 z-[3000] bg-[#050706]/97 grid grid-rows-[auto_1fr_auto]"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .3 }}>
      <div className="flex items-center justify-between px-6 h-16">
        <span className="meta">{String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")} · {name}</span>
        <button className="ctl" onClick={onClose} aria-label="Close gallery" autoFocus><Close width={18} height={18} /></button>
      </div>
      <div className="relative grid place-items-center px-4 md:px-20 min-h-0">
        <AnimatePresence mode="wait">
          <motion.img key={p.url} src={p.url} alt={`${name}, photo ${i + 1}`} className="max-h-full max-w-full object-contain rounded-md"
            initial={{ opacity: 0, scale: .98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: .35, ease: EASE }} />
        </AnimatePresence>
        {n > 1 && <>
          <button className="ctl absolute left-4 top-1/2 -translate-y-1/2" onClick={() => setI(x => (x - 1 + n) % n)} aria-label="Previous photo"><ChevronLeft /></button>
          <button className="ctl absolute right-4 top-1/2 -translate-y-1/2" onClick={() => setI(x => (x + 1) % n)} aria-label="Next photo"><ChevronRight /></button>
        </>}
      </div>
      <p className="px-6 py-5 text-center text-xs text-fg-3">
        {p.credit ? <>Photo: {p.credit}{p.license ? ` · ${p.license}` : ""}{p.source && <> · <a className="link" href={p.source} target="_blank" rel="noreferrer">source</a></>}</> : "Photo supplied with the submission"}
      </p>
    </motion.div>
  );
}

export default function Detail() {
  const { id } = useParams();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState("");
  const [box, setBox] = useState<number | null>(null);
  const [immersive, setImmersive] = useState(false);
  const closeImmersive = useCallback(() => setImmersive(false), []);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const { toast, el } = useToast();
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 700], ["0%", reduce ? "0%" : "18%"]);

  const load = useCallback(() => api<D>(`/destinations/${id}`).then(setD).catch(e => setErr(e.message)), [id]);
  useEffect(() => { setD(null); setBox(null); load(); }, [load]);
  const act = useToggle({ id: Number(id) }, load, toast);

  if (err) return <div className="wrap pt-40 pb-24 text-center grid gap-5 justify-items-center"><p className="display text-5xl">{err}</p><Link to="/explore" className="btn">Back to Explore</Link></div>;
  if (!d) return <div className="h-[65vh] bg-surface animate-pulse" />;

  const mine = d.reviewList.find(r => r.user_id === user?.id);
  const send = async () => {
    try { await api(`/destinations/${d.id}/reviews`, { body: { rating, comment } }); toast("Review saved"); setComment(""); load(); }
    catch (e: any) { toast(e.message, false); }
  };
  const del = async (rid: number) => { await api(`/reviews/${rid}`, { method: "DELETE" }); load(); };
  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: d.name, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch { /* cancelled */ }
  };
  const photos = d.photos?.length ? d.photos : d.images.map(url => ({ url, credit: null, license: null, source: null }));
  const elevRelevant = d.elevation_m != null && (d.elevation_m >= 300 || d.tags.some(t => ["mountain", "volcano", "glacier", "trek"].includes(t)));
  const nearest = d.nearby[0];
  const facts: [string, string][] = [
    ["Continent", d.continent ?? ""],
    ["Coordinates", fmtCoord(d.lat, d.lon)],
    ["Hemisphere", `${d.lat >= 0 ? "Northern" : "Southern"}, ${d.lon >= 0 ? "Eastern" : "Western"}`],
    ...(elevRelevant ? [["Elevation at marker", `${d.elevation_m!.toLocaleString("en-US")} m`] as [string, string]] : []),
    ...(d.best_months?.length ? [["Best time to visit", monthRanges(d.best_months)] as [string, string]] : []),
    ...(nearest ? [["Nearest ATLAS place", `${nearest.name}, ${nearest.km.toLocaleString("en-US")} km`] as [string, string]] : []),
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div>
      {el}
      {/* hero */}
      <section className="relative h-[65vh] min-h-[520px] overflow-hidden grain">
        <motion.div className="absolute inset-0 h-[120%] -top-[4%]" style={{ y: heroY }}>
          <motion.div className="w-full h-full" initial={{ scale: 1.06 }} animate={{ scale: 1 }} transition={{ duration: 2.2, ease: EASE }}>
            <Img src={photos[0]?.url} eager full className="w-full h-full" sizes="100vw" alt={`${d.name}, ${d.country}`} />
          </motion.div>
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-b from-bg/70 via-bg/0 to-bg/0 h-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/45 to-transparent" />
        <div className="relative z-10 wrap h-full flex flex-col justify-end pb-12">
          <nav aria-label="Breadcrumb" className="text-sm text-fg/70 mb-6">
            <Link to={sessionStorage.getItem("atlas_explore") ?? "/explore"} className="hover:text-fg">Explore</Link><span className="mx-2 opacity-50">/</span>
            {d.continent && <><Link to={`/explore?continent=${encodeURIComponent(d.continent)}`} className="hover:text-fg">{d.continent}</Link><span className="mx-2 opacity-50">/</span></>}
            <Link to={`/explore?country=${encodeURIComponent(d.country)}`} className="hover:text-fg">{d.country}</Link><span className="mx-2 opacity-50">/</span>
            <span className="text-fg" aria-current="page">{d.name}</span>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div className="grid gap-4 max-w-4xl">
              <motion.span className="eyebrow !text-fg/80" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .3, duration: .8 }}>
                {d.category ? `${label(d.category)} · ` : ""}{d.country}{d.region ? `, ${d.region}` : ""}
              </motion.span>
              <h1 className="display text-[clamp(56px,8vw,124px)] overflow-hidden pb-2">
                <motion.span className="block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 1, ease: EASE, delay: .15 }}>{d.name}</motion.span>
              </h1>
              <span className="meta !text-fg/70">{fmtCoord(d.lat, d.lon)}</span>
              {d.status !== "approved" && <span className={`status status-${d.status} w-fit`}>{d.status}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {photos.length > 0 && <button className="btn btn-outline-light !h-11" onClick={() => setImmersive(true)}><Expand width={16} height={16} /> Immersive experience</button>}
              <CompareButton d={{ id: d.id, name: d.name, country: d.country, image: photos[0]?.url ?? d.image }} className="icon-btn !w-11 !h-11" />
              <button className="icon-btn !w-11 !h-11" aria-pressed={!!d.liked} aria-label={d.liked ? "Remove like" : "Like"} onClick={() => act("like")}><Heart filled={d.liked} /></button>
              <button className="icon-btn save !w-11 !h-11" aria-pressed={!!d.saved} aria-label={d.saved ? "Remove from saved" : "Save"} onClick={() => act("favorite")}><Bookmark filled={d.saved} /></button>
              <button className="icon-btn !w-11 !h-11" aria-label="Share" onClick={share}><Share /></button>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap pt-14 pb-28 grid gap-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] items-start">
        <div className="grid gap-20 min-w-0">
          {/* five-image editorial gallery */}
          {photos.length > 0 && (
            <Reveal className="grid gap-3">
              <div className={`grid gap-3 ${photos.length >= 3 ? "md:grid-cols-4 md:grid-rows-2 md:h-[520px]" : "md:grid-cols-2 md:h-[420px]"}`}>
                {photos.slice(0, 5).map((p, i) => (
                  <button key={p.url} onClick={() => setBox(i)} aria-label={`Open photo ${i + 1} fullscreen`}
                    className={`group relative overflow-hidden rounded-lg bg-surface cursor-zoom-in aspect-[4/3] md:aspect-auto ${photos.length >= 3 && i === 0 ? "md:col-span-2 md:row-span-2" : ""} ${photos.length === 3 && i > 0 ? "md:col-span-2" : ""}`}>
                    <Img src={p.url} className="absolute inset-0 w-full h-full group-hover:scale-[1.04]" sizes={i === 0 ? "(max-width: 768px) 100vw, 45vw" : "(max-width: 768px) 100vw, 22vw"} full={i === 0} alt={`${d.name}, photo ${i + 1}`} />
                    {i === 0 && <span className="absolute right-3 bottom-3 icon-btn"><Expand width={15} height={15} /></span>}
                  </button>
                ))}
              </div>
              <p className="text-xs text-fg-3">
                {photos.some(p => p.credit) ? <>Photographs from Wikimedia Commons: {photos.slice(0, 5).filter(p => p.credit).map((p, i) => <span key={i}>{i ? "; " : ""}{p.credit} ({p.license})</span>)}. <Link to="/credits" className="link">All credits</Link></> : "Photos supplied with the submission."}
              </p>
            </Reveal>
          )}

          <Reveal className="grid gap-6">
            <span className="eyebrow eyebrow-gold">About</span>
            <p className="serif text-[clamp(26px,2.4vw,34px)] leading-[1.35] text-fg/90 max-w-[42ch]">{d.description}</p>
            <div className="flex flex-wrap gap-2">{d.tags.map(t => <Link key={t} to={`/explore?tag=${t}`} className="tag">{label(t)}</Link>)}</div>
          </Reveal>

          <Reveal className="grid gap-6">
            <span className="eyebrow eyebrow-gold">Geography</span>
            <dl className="grid sm:grid-cols-2 border-t border-line">
              {facts.map(([k, v]) => (
                <div key={k} className="py-5 border-b border-line sm:odd:pr-8 sm:even:pl-8 sm:even:border-l"><dt className="eyebrow !text-[10px] mb-2">{k}</dt><dd className={k === "Coordinates" || k.startsWith("Elevation") ? "mono" : ""}>{v}</dd></div>
              ))}
            </dl>
            {d.best_months?.length ? <p className="text-xs text-fg-3">Best time to visit is general travel guidance by calendar month. Elevation is sampled from a digital elevation model at the marker.</p> : null}
          </Reveal>

          {/* reviews */}
          <section className="grid gap-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="grid gap-3"><span className="eyebrow eyebrow-gold">Reviews</span><h2 className="display text-5xl">What travellers say</h2></div>
              {d.reviews > 0 && <span className="flex items-center gap-3"><Stars value={d.avg} /><span className="mono">{d.avg.toFixed(1)}</span><span className="text-fg-3 text-sm">from {d.reviews}</span></span>}
            </div>
            {user ? (
              <div className="panel p-6 grid gap-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <span className="font-semibold">{mine ? "Update your review" : "Write a review"}</span>
                  <div className="flex" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} role="radio" aria-checked={n === rating} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}
                        className={`p-1 cursor-pointer transition-colors ${n <= rating ? "text-gold" : "text-line-2 hover:text-fg-3"}`}><Star width={22} height={22} filled strokeWidth={0} /></button>
                    ))}
                  </div>
                </div>
                <textarea className="input" rows={3} placeholder="What was it like?" aria-label="Review text" value={comment} onChange={e => setComment(e.target.value)} />
                <button className="btn btn-gold justify-self-start" onClick={send}>{mine ? "Update review" : "Post review"}</button>
              </div>
            ) : <p className="text-fg-2"><Link to="/login" className="link">Log in</Link> to write a review.</p>}
            {d.reviewList.length === 0 && <p className="text-fg-3">No reviews yet. Be the first to write one.</p>}
            <ul className="border-t border-line">
              {d.reviewList.map(r => (
                <li key={r.review_id} className="py-6 border-b border-line grid gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-forest grid place-items-center text-[11px] font-bold">{r.full_name.split(" ").map(s => s[0]).slice(0, 2).join("")}</span>
                      <span className="grid"><span className="font-semibold">{r.full_name}</span><span className="meta">{new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></span>
                    </span>
                    <Stars value={r.rating} size={14} />
                  </div>
                  {r.comment && <p className="text-fg-2 leading-relaxed">{r.comment}</p>}
                  {(user?.id === r.user_id || user?.role === "admin") && <button className="text-sm text-bad hover:underline underline-offset-4 justify-self-start cursor-pointer" onClick={() => del(r.review_id)}>Delete review</button>}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* sticky information panel */}
        <aside className="lg:sticky lg:top-[100px] grid gap-5">
          <div className="panel p-6 grid gap-5">
            <div className="grid grid-cols-2 gap-5">
              <div><span className="eyebrow !text-[10px] block mb-2">Rating</span><Rating value={d.avg} count={d.reviews} /></div>
              <div><span className="eyebrow !text-[10px] block mb-2">Likes</span><span className="mono inline-flex items-center gap-1.5"><Heart width={14} height={14} filled className="text-heart" />{d.likes}</span></div>
              {d.category && <div><span className="eyebrow !text-[10px] block mb-2">Category</span><span>{label(d.category)}</span></div>}
              {d.best_months?.length ? <div><span className="eyebrow !text-[10px] block mb-2">Best season</span><span className="text-sm">{monthRanges(d.best_months)}</span></div> : null}
              {elevRelevant && <div><span className="eyebrow !text-[10px] block mb-2">Elevation at marker</span><span className="mono">{d.elevation_m!.toLocaleString("en-US")} m</span></div>}
            </div>
            <div className="grid gap-2">
              <button className={`btn ${d.saved ? "btn-gold" : ""}`} onClick={() => act("favorite")} aria-pressed={!!d.saved}><Bookmark width={16} height={16} filled={d.saved} />{d.saved ? "Saved" : "Save place"}</button>
              <button className={`btn ${d.visited ? "btn-gold" : "btn-quiet !border-line"}`} onClick={() => act("visit")} aria-pressed={!!d.visited}><Flag width={16} height={16} filled={d.visited} />{d.visited ? "Visited" : "I've been here"}</button>
            </div>
          </div>
          <div className="panel overflow-hidden">
            <MapView points={[{ id: d.id, name: d.name, lat: d.lat, lon: d.lon, sub: d.country }]} height={260} fit={false} highlight={[d.id]} zoom={6} key={d.id} className="!rounded-none" />
            <div className="px-5 py-4 flex items-center justify-between gap-3"><span className="meta">{fmtCoord(d.lat, d.lon)}</span><Link to="/globe" className="text-sm link">On the globe</Link></div>
          </div>
        </aside>
      </div>

      {(d.similar?.length > 0 || d.nearby.length > 0) && (
        <section className="border-t border-line">
          <div className="wrap py-24 grid gap-20">
            {d.similar?.length > 0 && (
              <div className="grid gap-10">
                <div className="flex items-end justify-between gap-4"><div className="grid gap-3"><span className="eyebrow eyebrow-gold">Similar landscapes</span><h2 className="display text-5xl">If you love this place</h2></div></div>
                <div className="grid gap-6 grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4">{d.similar.map((s, i) => <DestCard key={s.id} d={s} onChange={load} toast={toast} i={i} />)}</div>
              </div>
            )}
            {d.nearby.length > 0 && (
              <div className="grid gap-8">
                <div className="grid gap-3"><span className="eyebrow eyebrow-gold">Nearby</span><h2 className="display text-5xl">Closest on the map</h2></div>
                <ul className="grid gap-x-10 md:grid-cols-2 border-t border-line">
                  {d.nearby.map(n => (
                    <li key={n.id}>
                      <Link to={`/destination/${n.id}`} className="group flex items-center gap-5 py-4 border-b border-line">
                        <span className="w-20 aspect-[4/3] rounded-md overflow-hidden shrink-0"><Img src={thumb(n.image)} className="w-full h-full group-hover:scale-105" sizes="80px" /></span>
                        <span className="flex-1 min-w-0"><span className="serif text-2xl block truncate group-hover:text-gold transition-colors">{n.name}</span><span className="text-sm text-fg-2">{n.country}</span></span>
                        <span className="mono text-sm text-fg-2">{n.km.toLocaleString("en-US")} km</span>
                        <ArrowUpRight width={16} height={16} className="text-fg-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="meta">Closest places · heap Top-k on great-circle distance</p>
              </div>
            )}
          </div>
        </section>
      )}

      <AnimatePresence>{box !== null && <Lightbox photos={photos} start={box} name={d.name} onClose={() => setBox(null)} />}</AnimatePresence>
      <AnimatePresence>{immersive && <Immersive d={d} onClose={closeImmersive} />}</AnimatePresence>
    </div>
  );
}
