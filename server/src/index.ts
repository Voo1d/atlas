import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { pool, seedIfEmpty } from "./db.js";
import { byLikes, index } from "./atlasIndex.js";
import { fullSortTopK, heapTopK } from "./ds/MinHeap.js";
import { runAll } from "./bench.js";
import { CONSTRAINT_CASES, QUERIES } from "./sqlLab.js";
import { loginLimit, registerLimit, submitLimit } from "./rateLimit.js";
import { CONTINENTS, NATURE_GROUPS, SEASON_MONTHS, continentOf, countriesIn, primaryCategory } from "./geo.js";

/** Great-circle distance in km (used only for the "nearby places" list). */
function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";
const PORT = Number(process.env.PORT ?? 4000);

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// ---------- helpers ----------
interface AuthUser { id: number; role: "user" | "admin"; name: string }
declare module "express-serve-static-core" { interface Request { user?: AuthUser } }

const wrap = (fn: (req: Request, res: Response) => Promise<unknown> | unknown) =>
  (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res)).catch(next);

function parseAuth(req: Request, _res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) {
    try { req.user = jwt.verify(h.slice(7), SECRET) as AuthUser; } catch { /* anonymous */ }
  }
  next();
}
function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Please log in." });
  next();
}
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Administrators only." });
  next();
}
const sign = (u: { user_id: number; role: string; full_name: string }) =>
  jwt.sign({ id: u.user_id, role: u.role, name: u.full_name }, SECRET, { expiresIn: "7d" });

app.use(parseAuth);

// ---------- auth ----------
app.post("/api/auth/register", registerLimit, wrap(async (req, res) => {
  const { fullName, email, password } = req.body ?? {};
  if (!fullName?.trim() || !/^\S+@\S+\.\S+$/.test(email ?? "") || (password ?? "").length < 6)
    return res.status(400).json({ error: "Name, a valid e-mail and a password of 6+ characters are required." });
  const hash = await bcrypt.hash(password, 10);
  const r = await pool.query(
    "INSERT INTO users(full_name,email,password_hash) VALUES ($1,$2,$3) RETURNING user_id, full_name, role",
    [fullName.trim(), email.toLowerCase(), hash]);
  res.json({ token: sign(r.rows[0]), user: { id: r.rows[0].user_id, name: r.rows[0].full_name, role: r.rows[0].role } });
}));

app.post("/api/auth/login", loginLimit, wrap(async (req, res) => {
  const { email, password } = req.body ?? {};
  const r = await pool.query("SELECT * FROM users WHERE email=$1", [String(email ?? "").toLowerCase()]);
  const u = r.rows[0];
  if (!u || !(await bcrypt.compare(String(password ?? ""), u.password_hash)))
    return res.status(401).json({ error: "Wrong e-mail or password." });
  res.json({ token: sign(u), user: { id: u.user_id, name: u.full_name, role: u.role } });
}));

// ---------- catalogue ----------
const DEST_SELECT = `
  SELECT d.destination_id AS id, d.name, d.country, d.region, d.description,
         d.latitude::float AS lat, d.longitude::float AS lon, d.status, d.created_at,
         COALESCE(p.likes,0)::int AS likes, COALESCE(p.saves,0)::int AS saves,
         COALESCE(p.avg_rating,0)::float AS avg, COALESCE(p.review_count,0)::int AS reviews,
         COALESCE((SELECT array_agg(t.name ORDER BY t.name) FROM destination_tags dt
                   JOIN tags t USING(tag_id) WHERE dt.destination_id=d.destination_id),'{}') AS tags,
         (SELECT image_url FROM destination_images i WHERE i.destination_id=d.destination_id
          ORDER BY display_order LIMIT 1) AS image,
         d.elevation_m,
         (SELECT t.name FROM destination_tags dt JOIN tags t USING(tag_id)
           WHERE dt.destination_id=d.destination_id AND dt.is_primary LIMIT 1) AS primary_tag,
         COALESCE((SELECT array_agg(m.month ORDER BY m.month) FROM destination_best_months m
                   WHERE m.destination_id=d.destination_id),'{}') AS best_months
  FROM destinations d LEFT JOIN destination_popularity p USING(destination_id)`;

async function userFlags(userId: number | undefined) {
  if (!userId) return { liked: new Set<number>(), saved: new Set<number>(), visited: new Set<number>() };
  const [l, f, v] = await Promise.all([
    pool.query("SELECT destination_id FROM likes WHERE user_id=$1", [userId]),
    pool.query("SELECT destination_id FROM favorites WHERE user_id=$1", [userId]),
    pool.query("SELECT destination_id FROM visits WHERE user_id=$1", [userId]),
  ]);
  const ids = (r: { rows: { destination_id: number }[] }) => new Set<number>(r.rows.map(x => x.destination_id));
  return { liked: ids(l), saved: ids(f), visited: ids(v) };
}
/** Adds per-user flags plus derived fields (display category, continent) to destination rows. */
const decorate = (r: any) => ({ ...r, category: primaryCategory(r.tags ?? [], r.primary_tag), continent: continentOf(r.country) });
const withFlags = (rows: any[], fl: Awaited<ReturnType<typeof userFlags>>) =>
  rows.map(r => ({ ...decorate(r), liked: fl.liked.has(r.id), saved: fl.saved.has(r.id), visited: fl.visited.has(r.id) }));

app.get("/api/destinations", wrap(async (req, res) => {
  const { q, country, tag, tags, continent, sort = "popular", minRating } = req.query as Record<string, string | undefined>;
  const where: string[] = ["d.status='approved'"];
  const params: unknown[] = [];
  if (q) { params.push(`%${q}%`); where.push(`(d.name ILIKE $${params.length} OR d.country ILIKE $${params.length} OR d.description ILIKE $${params.length})`); }
  if (country) { params.push(country); where.push(`d.country=$${params.length}`); }
  if (tag) { params.push(tag); where.push(`EXISTS (SELECT 1 FROM destination_tags dt JOIN tags t USING(tag_id) WHERE dt.destination_id=d.destination_id AND t.name=$${params.length})`); }
  if (tags) { params.push(tags.split(",").map(t => t.trim()).filter(Boolean)); where.push(`EXISTS (SELECT 1 FROM destination_tags dt JOIN tags t USING(tag_id) WHERE dt.destination_id=d.destination_id AND t.name = ANY($${params.length}))`); }
  if (continent) { params.push(countriesIn(continent)); where.push(`d.country = ANY($${params.length})`); }
  if (minRating) { params.push(Number(minRating)); where.push(`COALESCE(p.avg_rating,0) >= $${params.length}`); }
  const order = ({ popular: "COALESCE(p.likes,0) DESC, d.name", rating: "COALESCE(p.avg_rating,0) DESC, d.name",
    name: "d.name", newest: "d.created_at DESC" } as Record<string, string>)[sort] ?? "d.name";
  const r = await pool.query(`${DEST_SELECT} WHERE ${where.join(" AND ")} ORDER BY ${order}`, params);
  res.json(withFlags(r.rows, await userFlags(req.user?.id)));
}));

app.get("/api/destinations/:id", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const r = await pool.query(`${DEST_SELECT} WHERE d.destination_id=$1`, [id]);
  const d = r.rows[0];
  if (!d || (d.status !== "approved" && req.user?.role !== "admin" && !(await ownsDest(req.user?.id, id))))
    return res.status(404).json({ error: "Destination not found." });
  const [imgs, revs] = await Promise.all([
    pool.query("SELECT image_url AS url, credit, license, source_url AS source FROM destination_images WHERE destination_id=$1 ORDER BY display_order", [id]),
    pool.query(`SELECT r.review_id, r.rating, r.comment, r.created_at, u.full_name, r.user_id
                FROM reviews r JOIN users u USING(user_id) WHERE r.destination_id=$1 ORDER BY r.created_at DESC`, [id]),
  ]);
  const fl = await userFlags(req.user?.id);
  // nearby: the 6 closest approved places (heap Top-k on distance)
  const nearby = d.status === "approved"
    ? heapTopK(index.list.filter(n => n.id !== id).map(n => ({ n, km: haversine(d, n) })), 6, (a, b) => a.km - b.km)
        .map(({ n, km }) => ({ id: n.id, name: n.name, country: n.country, image: n.image, km: Math.round(km) }))
    : [];
  // similar: approved places sharing the most tags (ties: more likes first)
  const mine = new Set<string>(d.tags);
  const similar = index.list.filter(n => n.id !== id)
    .map(n => ({ n, shared: n.tags.filter(t => mine.has(t)).length }))
    .filter(x => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || b.n.likes - a.n.likes)
    .slice(0, 4)
    .map(({ n }) => decorate({ id: n.id, name: n.name, country: n.country, image: n.image, tags: n.tags, primary_tag: n.primary_tag, avg: n.avg, reviews: n.reviews, likes: n.likes }));
  res.json({ ...decorate(d), liked: fl.liked.has(id), saved: fl.saved.has(id), visited: fl.visited.has(id),
    images: imgs.rows.map(x => x.url), photos: imgs.rows, reviewList: revs.rows, nearby, similar });
}));
async function ownsDest(userId: number | undefined, id: number) {
  if (!userId) return false;
  const r = await pool.query("SELECT 1 FROM destinations WHERE destination_id=$1 AND created_by=$2", [id, userId]);
  return r.rowCount! > 0;
}

app.get("/api/meta", wrap(async (_req, res) => {
  const [c, t] = await Promise.all([
    pool.query("SELECT country, COUNT(*)::int AS n FROM destinations WHERE status='approved' GROUP BY country ORDER BY country"),
    pool.query(`SELECT t.name, COUNT(*)::int AS n FROM tags t JOIN destination_tags dt USING(tag_id)
                JOIN destinations d USING(destination_id) WHERE d.status='approved' GROUP BY t.name ORDER BY t.name`),
  ]);
  const s = await pool.query(`SELECT (SELECT COUNT(*) FROM destinations WHERE status='approved')::int AS destinations,
    (SELECT COUNT(*) FROM users)::int AS users, (SELECT COUNT(*) FROM reviews)::int AS reviews`);
  res.json({ countries: c.rows, tags: t.rows, stats: s.rows[0], continents: CONTINENTS });
}));

// ---------- member actions ----------
function toggle(table: "likes" | "favorites") {
  return wrap(async (req, res) => {
    const id = Number(req.params.id);
    const del = await pool.query(`DELETE FROM ${table} WHERE user_id=$1 AND destination_id=$2`, [req.user!.id, id]);
    if (!del.rowCount) await pool.query(`INSERT INTO ${table}(user_id,destination_id) VALUES ($1,$2)`, [req.user!.id, id]);
    await index.rebuild();
    res.json({ active: !del.rowCount });
  });
}
app.post("/api/destinations/:id/like", requireAuth, toggle("likes"));
app.post("/api/destinations/:id/favorite", requireAuth, toggle("favorites"));

/** "I have been here": toggles a row in visits. */
app.post("/api/destinations/:id/visit", requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const del = await pool.query("DELETE FROM visits WHERE user_id=$1 AND destination_id=$2", [req.user!.id, id]);
  if (!del.rowCount) await pool.query("INSERT INTO visits(user_id,destination_id) VALUES ($1,$2)", [req.user!.id, id]);
  res.json({ active: !del.rowCount });
}));

app.get("/api/me/visited", requireAuth, wrap(async (req, res) => {
  const r = await pool.query(`${DEST_SELECT} JOIN visits v ON v.destination_id=d.destination_id
    WHERE v.user_id=$1 AND d.status='approved' ORDER BY v.visited_at DESC`, [req.user!.id]);
  res.json(withFlags(r.rows, await userFlags(req.user!.id)));
}));

// ---------- collections ----------
app.get("/api/me/collections", requireAuth, wrap(async (req, res) => {
  const r = await pool.query(`
    SELECT c.collection_id AS id, c.name, c.created_at,
           COALESCE(array_agg(ci.destination_id ORDER BY ci.added_at DESC) FILTER (WHERE ci.destination_id IS NOT NULL), '{}') AS items,
           COALESCE((SELECT array_agg(x.image_url) FROM (
              SELECT (SELECT image_url FROM destination_images i WHERE i.destination_id=ci2.destination_id ORDER BY display_order LIMIT 1) AS image_url
              FROM collection_items ci2 WHERE ci2.collection_id=c.collection_id ORDER BY ci2.added_at DESC LIMIT 4) x), '{}') AS covers
    FROM collections c LEFT JOIN collection_items ci ON ci.collection_id=c.collection_id
    WHERE c.user_id=$1 GROUP BY c.collection_id ORDER BY c.created_at DESC`, [req.user!.id]);
  res.json(r.rows);
}));

app.post("/api/collections", requireAuth, wrap(async (req, res) => {
  const name = String(req.body?.name ?? "").trim().slice(0, 80);
  if (!name) return res.status(400).json({ error: "Give the collection a name." });
  const r = await pool.query("INSERT INTO collections(user_id,name) VALUES ($1,$2) RETURNING collection_id AS id, name", [req.user!.id, name]);
  res.status(201).json(r.rows[0]);
}));

app.patch("/api/collections/:id", requireAuth, wrap(async (req, res) => {
  const name = String(req.body?.name ?? "").trim().slice(0, 80);
  if (!name) return res.status(400).json({ error: "Give the collection a name." });
  const r = await pool.query("UPDATE collections SET name=$1 WHERE collection_id=$2 AND user_id=$3", [name, Number(req.params.id), req.user!.id]);
  if (!r.rowCount) return res.status(404).json({ error: "Collection not found." });
  res.json({ ok: true });
}));

app.delete("/api/collections/:id", requireAuth, wrap(async (req, res) => {
  const r = await pool.query("DELETE FROM collections WHERE collection_id=$1 AND user_id=$2", [Number(req.params.id), req.user!.id]);
  if (!r.rowCount) return res.status(404).json({ error: "Collection not found." });
  res.json({ ok: true });
}));

/** Adds or removes one destination in one of the user's own collections. */
app.post("/api/collections/:id/items", requireAuth, wrap(async (req, res) => {
  const cid = Number(req.params.id), did = Number(req.body?.destination_id);
  if (!Number.isInteger(did)) return res.status(400).json({ error: "destination_id is required." });
  const own = await pool.query("SELECT 1 FROM collections WHERE collection_id=$1 AND user_id=$2", [cid, req.user!.id]);
  if (!own.rowCount) return res.status(404).json({ error: "Collection not found." });
  const del = await pool.query("DELETE FROM collection_items WHERE collection_id=$1 AND destination_id=$2", [cid, did]);
  if (!del.rowCount) await pool.query("INSERT INTO collection_items(collection_id,destination_id) VALUES ($1,$2)", [cid, did]);
  res.json({ active: !del.rowCount });
}));

// ---------- profile ----------
app.get("/api/me/profile", requireAuth, wrap(async (req, res) => {
  const uid = req.user!.id;
  const u = await pool.query("SELECT user_id AS id, full_name AS name, email, role, created_at FROM users WHERE user_id=$1", [uid]);
  const c = await pool.query(`SELECT
      (SELECT COUNT(*) FROM favorites WHERE user_id=$1)::int AS saved,
      (SELECT COUNT(*) FROM visits WHERE user_id=$1)::int AS visited,
      (SELECT COUNT(*) FROM likes WHERE user_id=$1)::int AS likes,
      (SELECT COUNT(*) FROM reviews WHERE user_id=$1)::int AS reviews,
      (SELECT COUNT(*) FROM collections WHERE user_id=$1)::int AS collections,
      (SELECT COUNT(*) FROM destinations WHERE created_by=$1)::int AS suggested,
      (SELECT COUNT(*) FROM destinations WHERE created_by=$1 AND status='approved')::int AS published,
      (SELECT COUNT(DISTINCT country) FROM destinations WHERE status='approved')::int AS countries_total`, [uid]);
  const vc = await pool.query(`SELECT DISTINCT d.country FROM visits v JOIN destinations d USING(destination_id) WHERE v.user_id=$1`, [uid]);
  const countries = vc.rows.map(r => r.country as string);
  const continents = [...new Set(countries.map(continentOf).filter(Boolean))];
  const st = c.rows[0];
  // achievements are derived only from what the user actually did
  const achievements = [
    { key: "first-save", title: "First keepsake", detail: "Saved a place", earned: st.saved >= 1 },
    { key: "first-visit", title: "Boots on the ground", detail: "Marked a place as visited", earned: st.visited >= 1 },
    { key: "five-countries", title: "Border crosser", detail: "Visited places in 5 countries", earned: countries.length >= 5 },
    { key: "three-continents", title: "Continental", detail: "Visited places on 3 continents", earned: continents.length >= 3 },
    { key: "first-review", title: "Field notes", detail: "Wrote a review", earned: st.reviews >= 1 },
    { key: "curator", title: "Curator", detail: "Created a collection", earned: st.collections >= 1 },
    { key: "scout", title: "Scout", detail: "Had a suggested place published", earned: st.published >= 1 },
  ];
  res.json({ user: u.rows[0], stats: { ...st, countries: countries.length, continents: continents.length, continents_total: CONTINENTS.length },
    countries, continents, achievements });
}));

app.post("/api/destinations/:id/reviews", requireAuth, wrap(async (req, res) => {
  const { rating, comment } = req.body ?? {};
  await pool.query(
    `INSERT INTO reviews(user_id,destination_id,rating,comment) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id,destination_id) DO UPDATE SET rating=EXCLUDED.rating, comment=EXCLUDED.comment, created_at=now()`,
    [req.user!.id, Number(req.params.id), Number(rating), String(comment ?? "").slice(0, 2000)]);
  await index.rebuild();
  res.json({ ok: true });
}));

app.delete("/api/reviews/:id", requireAuth, wrap(async (req, res) => {
  const r = await pool.query("DELETE FROM reviews WHERE review_id=$1 AND (user_id=$2 OR $3='admin')",
    [Number(req.params.id), req.user!.id, req.user!.role]);
  if (!r.rowCount) return res.status(403).json({ error: "You cannot delete this review." });
  await index.rebuild();
  res.json({ ok: true });
}));

app.get("/api/me/saved", requireAuth, wrap(async (req, res) => {
  const r = await pool.query(`${DEST_SELECT} JOIN favorites f ON f.destination_id=d.destination_id
    WHERE f.user_id=$1 AND d.status='approved' ORDER BY f.created_at DESC`, [req.user!.id]);
  res.json(withFlags(r.rows, await userFlags(req.user!.id)));
}));

app.get("/api/me/submissions", requireAuth, wrap(async (req, res) => {
  const r = await pool.query(`${DEST_SELECT} WHERE d.created_by=$1 ORDER BY d.created_at DESC`, [req.user!.id]);
  res.json(r.rows);
}));

app.post("/api/destinations", requireAuth, submitLimit, wrap(async (req, res) => {
  const b = req.body ?? {};
  const lat = Number(b.lat), lon = Number(b.lon);
  if (!b.name?.trim() || !b.country?.trim()) return res.status(400).json({ error: "Name and country are required." });
  if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180))
    return res.status(400).json({ error: "Latitude must be in [-90, 90] and longitude in [-180, 180]." });
  // an admin's own place needs no moderation; a member's place waits as pending
  const status = req.user!.role === "admin" ? "approved" : "pending";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const d = await client.query(
      `INSERT INTO destinations(created_by,name,country,region,description,latitude,longitude,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING destination_id`,
      [req.user!.id, b.name.trim(), b.country.trim(), b.region?.trim() || null, b.description ?? "", lat, lon, status]);
    const id = d.rows[0].destination_id;
    const imgs: string[] = (b.images ?? []).map((s: string) => s.trim()).filter(Boolean).slice(0, 6);
    for (let i = 0; i < imgs.length; i++)
      await client.query("INSERT INTO destination_images(destination_id,image_url,display_order) VALUES ($1,$2,$3)", [id, imgs[i], i]);
    for (const raw of (b.tags ?? []).slice(0, 8)) {
      const name = String(raw).trim().toLowerCase().replace(/\s+/g, "-");
      if (!name) continue;
      const t = await client.query(
        "INSERT INTO tags(name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING tag_id", [name]);
      await client.query("INSERT INTO destination_tags VALUES ($1,$2) ON CONFLICT DO NOTHING", [id, t.rows[0].tag_id]);
    }
    await client.query("COMMIT");
    if (status === "approved") await index.rebuild();
    res.status(201).json({ id, status });
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}));

// ---------- landing page ----------
const dayIndex = () => Math.floor(Date.now() / 86_400_000);
const brief = (n: any) => decorate({ id: n.id, name: n.name, country: n.country, region: n.region, description: n.description,
  lat: n.lat, lon: n.lon, image: n.image, tags: n.tags, primary_tag: n.primary_tag, elevation_m: n.elevation_m,
  avg: n.avg, reviews: n.reviews, likes: n.likes, saves: n.saves });

/** URL of the k-th photo (display order) of a named place, or its cover if it has fewer photos. */
async function photoOf(name: string, k = 0) {
  const d = index.list.find(x => x.name === name);
  if (!d) return null;
  const r = await pool.query("SELECT image_url FROM destination_images WHERE destination_id=$1 ORDER BY display_order OFFSET $2 LIMIT 1", [d.id, k]);
  return { ...brief(d), image: r.rows[0]?.image_url ?? d.image };
}

/**
 * Geographical extremes of the approved catalogue, computed from the stored coordinates and the
 * marker elevation (sampled from a DEM). Each claim is scoped to "in ATLAS".
 */
function extremes() {
  const L = index.list;
  if (!L.length) return [];
  const by = (f: (d: (typeof L)[number]) => number, dir: 1 | -1) => [...L].sort((a, b) => dir * (f(b) - f(a)))[0];
  const withEl = L.filter(d => d.elevation_m != null);
  const out = [
    { k: "Northernmost", d: by(d => d.lat, 1), v: null as number | null, note: "Highest latitude in ATLAS" },
    { k: "Southernmost", d: by(d => d.lat, -1), v: null, note: "Lowest latitude in ATLAS" },
    { k: "Easternmost", d: by(d => d.lon, 1), v: null, note: "Greatest east longitude in ATLAS" },
    { k: "Westernmost", d: by(d => d.lon, -1), v: null, note: "Greatest west longitude in ATLAS" },
  ];
  if (withEl.length) {
    const hi = [...withEl].sort((a, b) => b.elevation_m! - a.elevation_m!)[0];
    const lo = [...withEl].sort((a, b) => a.elevation_m! - b.elevation_m!)[0];
    out.push({ k: "Highest", d: hi, v: hi.elevation_m, note: "Highest marker elevation in ATLAS" });
    out.push({ k: "Lowest", d: lo, v: lo.elevation_m, note: "Lowest marker elevation in ATLAS" });
  }
  return out.map(({ k, d, v, note }) => ({ k, note, v, id: d.id, name: d.name, country: d.country, lat: d.lat, lon: d.lon, image: d.image }));
}

/** Orders stops as a short route: greedy nearest neighbour from the first stop. */
function route<T extends { lat: number; lon: number }>(stops: T[]): T[] {
  if (stops.length < 3) return stops;
  const left = stops.slice(1), out = [stops[0]];
  while (left.length) {
    const cur = out[out.length - 1];
    let bi = 0;
    left.forEach((s, i) => { if (haversine(cur, s) < haversine(cur, left[bi])) bi = i; });
    out.push(left.splice(bi, 1)[0]);
  }
  return out;
}

app.get("/api/home", wrap(async (_req, res) => {
  const list = index.list.filter(d => d.image);
  const months = await pool.query(`SELECT destination_id AS id, array_agg(month ORDER BY month) AS months FROM destination_best_months GROUP BY destination_id`);
  const best = new Map<number, number[]>(months.rows.map(r => [r.id, r.months]));
  const tagCount = (tags: string[]) => list.filter(d => d.tags.some(t => tags.includes(t)));
  const countries = new Set(index.list.map(d => d.country));
  const allTags = new Set(index.list.flatMap(d => d.tags));
  const reviews = await pool.query("SELECT COUNT(*)::int AS n FROM reviews r JOIN destinations d USING(destination_id) WHERE d.status='approved'");
  // every cover is the most-liked place of its group, so each image is a real photograph of that place
  const cover = (arr: typeof list) => [...arr].sort((a, b) => b.likes - a.likes || a.id - b.id)[0];
  // each tile uses a chosen photograph of a place that really belongs to the group (checked against its tags)
  const categories = await Promise.all(NATURE_GROUPS.map(async g => {
    const items = tagCount(g.tags);
    const chosen = g.cover && items.some(d => d.name === g.cover!.name) ? await photoOf(g.cover.name, g.cover.k) : null;
    const c = chosen ?? cover(items);
    return { key: g.key, label: g.label, tags: g.tags, blurb: g.blurb, count: items.length, image: c?.image ?? null, place: c?.name ?? null };
  }));
  const continents = CONTINENTS.map(name => {
    const items = list.filter(d => continentOf(d.country) === name);
    const c = cover(items);
    return { name, count: items.length, image: c?.image ?? null, place: c?.name ?? null };
  });
  // destination of the day: rotates daily through well-rated places with at least 3 reviews
  const rated = list.filter(d => d.reviews >= 3 && d.avg >= 4).sort((a, b) => a.id - b.id);
  const f = rated[dayIndex() % Math.max(1, rated.length)] ?? list[0];
  const featured = f ? { ...brief(f), best_months: best.get(f.id) ?? [], elevation_m: null as number | null } : null;
  if (featured) {
    const e = await pool.query("SELECT elevation_m FROM destinations WHERE destination_id=$1", [featured.id]);
    featured.elevation_m = e.rows[0]?.elevation_m ?? null;
  }
  // hidden gems: the least engaged places (fewest likes + saves + reviews), photo required
  const hidden = [...list].filter(d => d.id !== f?.id).sort((a, b) => (a.likes + a.saves + a.reviews) - (b.likes + b.saves + b.reviews) || a.id - b.id).slice(0, 3).map(brief);
  const seasons = Object.fromEntries(Object.entries(SEASON_MONTHS).map(([season, ms]) => {
    const fit = list.filter(d => (best.get(d.id) ?? []).some(m => ms.includes(m)))
      .sort((a, b) => b.avg - a.avg || b.likes - a.likes);
    return [season, { count: fit.length, places: fit.slice(0, 3).map(d => ({ ...brief(d), best_months: best.get(d.id) ?? [] })) }];
  }));
  const top = heapTopK(index.list, 3, byLikes).map(brief);
  // hero: well-known dramatic landscapes, rotated as slides
  const heroPicks: [string, number][] = [["Geiranger Fjord", 0], ["Lofoten Islands", 0], ["Torres del Paine", 0], ["Moraine Lake", 0], ["Dolomites", 1], ["Wadi Rum", 1]];
  const hero = (await Promise.all(heroPicks.map(([n, k]) => photoOf(n, k)))).filter(Boolean);
  // "The many faces of Earth": one real photograph per scene
  const storyPicks: [string, string, number][] = [["mountains", "Matterhorn", 1], ["deserts", "Sossusvlei", 1], ["oceans", "Maldives Atolls", 0]];
  const story = (await Promise.all(storyPicks.map(async ([scene, n, k]) => { const p = await photoOf(n, k); return p && { scene, ...p }; }))).filter(Boolean);
  const closing = list.find(d => d.name === "Milford Sound") ?? list[1];
  res.json({
    stats: { destinations: index.list.length, countries: countries.size, reviews: reviews.rows[0].n, categories: allTags.size },
    hero, story, categories, featured, hidden, continents, seasons, top, closing: closing ? brief(closing) : null, extremes: extremes(),
    points: index.list.map(d => ({ id: d.id, lat: d.lat, lon: d.lon })),
  });
}));

// ---------- journey mode ----------
/** Curated tours generated from the live catalogue; every stop is a real approved place with its stored coordinates. */
app.get("/api/journeys", (_req, res) => {
  const L = index.list.filter(d => d.image);
  const has = (...t: string[]) => (d: (typeof L)[number]) => d.tags.some(x => t.includes(x));
  const top = (arr: typeof L, n: number) => [...arr].sort((a, b) => b.likes - a.likes || b.avg - a.avg || a.id - b.id).slice(0, n);
  const stop = (d: (typeof L)[number], note?: string) => ({ ...brief(d), note: note ?? null });
  // Around the world: the most-liked place of each continent, travelling west to east
  const world = CONTINENTS.map(c => top(L.filter(d => continentOf(d.country) === c), 1)[0]).filter(Boolean).sort((a, b) => a.lon - b.lon);
  const hidden = [...L].sort((a, b) => (a.likes + a.saves + a.reviews) - (b.likes + b.saves + b.reviews) || a.id - b.id).slice(0, 6);
  const ex = extremes();
  const journeys = [
    { key: "world", title: "Around the World", blurb: "The most-loved place on every continent, flown west to east.", stops: world.map(d => stop(d, continentOf(d.country) ?? undefined)) },
    { key: "mountains", title: "Mountain Odyssey", blurb: "Six of the best-loved mountain landscapes in ATLAS.", stops: route(top(L.filter(has("mountain", "volcano")), 6)).map(d => stop(d)) },
    { key: "water", title: "Wonders of Water", blurb: "Waterfalls, lakes and fjords, ordered as a continuous route.", stops: route(top(L.filter(has("waterfall", "lake", "fjord")), 6)).map(d => stop(d)) },
    { key: "desert", title: "Desert Expedition", blurb: "Dunes, salt flats and desert canyons.", stops: route(top(L.filter(has("desert", "salt-flat")), 6)).map(d => stop(d)) },
    { key: "hidden", title: "Hidden Gems", blurb: "The six places with the fewest likes, saves and reviews so far.", stops: route(hidden).map(d => stop(d)) },
    { key: "extremes", title: "Natural Extremes", blurb: "The geographical extremes of the ATLAS catalogue.",
      // one stop per place; a place holding two records (e.g. westernmost and highest) lists both
      stops: [...new Set(ex.map(e => e.id))].map(id => stop(index.byId.get(id)!,
        ex.filter(e => e.id === id).map(e => `${e.note}${e.v != null ? ` (${e.v.toLocaleString("en-US")} m)` : ""}`).join(" · "))) },
  ].filter(j => j.stops.length >= 2);
  res.json(journeys);
});

// ---------- explorer passport ----------
/** Achievement rules. Progress is computed from the visits table only, so nothing is ever invented. */
const FAMILY_TAGS: Record<string, string[]> = {
  mountain: ["mountain", "volcano", "glacier"], water: ["waterfall", "lake", "fjord", "river", "wetland"], coast: ["coast", "island", "reef", "cliff"],
  forest: ["forest", "rainforest", "savanna", "wildlife"], desert: ["desert", "salt-flat", "canyon"],
};
app.get("/api/me/passport", requireAuth, wrap(async (req, res) => {
  const uid = req.user!.id;
  const u = await pool.query("SELECT full_name AS name, created_at FROM users WHERE user_id=$1", [uid]);
  // every place this user marked as visited, oldest visit first (one row per visit: PK is (user_id, destination_id))
  const v = await pool.query(`
    SELECT d.destination_id AS id, d.name, d.country, d.region,
           d.latitude::float AS lat, d.longitude::float AS lon, v.visited_at,
           COALESCE(array_agg(t.name ORDER BY t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags,
           MAX(t.name) FILTER (WHERE dt.is_primary) AS primary_tag
    FROM visits v
    JOIN destinations d ON d.destination_id = v.destination_id
    LEFT JOIN destination_tags dt ON dt.destination_id = d.destination_id
    LEFT JOIN tags t ON t.tag_id = dt.tag_id
    WHERE v.user_id = $1 AND d.status = 'approved'
    GROUP BY d.destination_id, v.visited_at
    ORDER BY v.visited_at ASC`, [uid]);
  const stamps = v.rows.map(r => ({ ...decorate(r), visited_at: r.visited_at }));
  const totalCountries = new Set(index.list.map(d => d.country)).size;
  const cats = new Set(index.list.map(d => primaryCategory(d.tags, d.primary_tag)).filter(Boolean));
  // running tallies in visit order, so each achievement knows the visit that completed it
  type Rule = { key: string; title: string; rule: string; goal: number; count: (s: typeof stamps) => number };
  const continentsOf = (s: typeof stamps) => new Set(s.map(x => x.continent).filter(Boolean)).size;
  const tagged = (tags: string[]) => (s: typeof stamps) => s.filter(x => x.tags.some((t: string) => tags.includes(t))).length;
  const rules: Rule[] = [
    { key: "first", title: "First Discovery", rule: "Mark your first place as visited", goal: 1, count: s => s.length },
    { key: "mountain", title: "Mountain Explorer", rule: "Visit 3 places tagged mountain, volcano or glacier", goal: 3, count: tagged(FAMILY_TAGS.mountain) },
    { key: "waterfall", title: "Waterfall Hunter", rule: "Visit 3 places tagged waterfall", goal: 3, count: tagged(["waterfall"]) },
    { key: "desert", title: "Desert Wanderer", rule: "Visit 2 places tagged desert or salt flat", goal: 2, count: tagged(["desert", "salt-flat"]) },
    { key: "continents", title: "Across Continents", rule: "Visit places on 3 different continents", goal: 3, count: continentsOf },
    { key: "borders", title: "Border Crosser", rule: "Visit places in 5 different countries", goal: 5, count: s => new Set(s.map(x => x.country)).size },
    { key: "world", title: "World Explorer", rule: `Visit places on all ${CONTINENTS.length} inhabited continents in ATLAS`, goal: CONTINENTS.length, count: continentsOf },
  ];
  const achievements = rules.map(r => {
    const n = r.count(stamps);
    let earned_at: string | null = null;
    if (n >= r.goal) for (let i = 1; i <= stamps.length; i++) if (r.count(stamps.slice(0, i)) >= r.goal) { earned_at = stamps[i - 1].visited_at; break; }
    return { key: r.key, title: r.title, rule: r.rule, goal: r.goal, progress: Math.min(n, r.goal), earned: n >= r.goal, earned_at };
  });
  const families = Object.entries(FAMILY_TAGS).map(([key, tags]) => ({ key, visited: stamps.filter(x => x.tags.some((t: string) => tags.includes(t))).length }));
  res.json({
    user: u.rows[0], stamps: [...stamps].reverse(),
    stats: {
      destinations: stamps.length, destinations_total: index.list.length,
      countries: new Set(stamps.map(x => x.country)).size, countries_total: totalCountries,
      continents: continentsOf(stamps), continents_total: CONTINENTS.length,
      categories: new Set(stamps.map(x => x.category).filter(Boolean)).size, categories_total: cats.size,
    },
    families, achievements,
  });
}));

// ---------- comparison ----------
/** Up to three places side by side, with great-circle (haversine) distances between each pair. */
app.get("/api/compare", wrap(async (req, res) => {
  const ids = String(req.query.ids ?? "").split(",").map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 3);
  if (!ids.length) return res.json({ places: [], distances: [] });
  const r = await pool.query(`${DEST_SELECT} WHERE d.destination_id = ANY($1) AND d.status='approved'`, [ids]);
  const rows = withFlags(r.rows, await userFlags(req.user?.id));
  const places = ids.map(id => rows.find(x => x.id === id)).filter(Boolean);
  const distances: { a: number; b: number; km: number }[] = [];
  for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++)
    distances.push({ a: places[i].id, b: places[j].id, km: Math.round(haversine(places[i], places[j])) });
  res.json({ places, distances });
}));

app.get("/api/random", (_req, res) => {
  const list = index.list;
  res.json(list.length ? { id: list[Math.floor(Math.random() * list.length)].id } : null);
});

/** Photo credits for every displayed image (licence attribution). */
app.get("/api/credits", wrap(async (_req, res) => {
  const r = await pool.query(`SELECT d.destination_id AS id, d.name, i.image_url AS url, i.credit, i.license, i.source_url AS source
    FROM destination_images i JOIN destinations d USING(destination_id)
    WHERE d.status='approved' AND i.credit IS NOT NULL ORDER BY d.name, i.display_order`);
  res.json(r.rows);
}));

// ---------- admin ----------
app.get("/api/admin/pending", requireAuth, requireAdmin, wrap(async (_req, res) => {
  const r = await pool.query(`SELECT d.destination_id AS id, d.name, d.country, d.region, d.description,
      d.latitude::float AS lat, d.longitude::float AS lon, d.created_at, u.full_name AS submitted_by,
      (SELECT image_url FROM destination_images i WHERE i.destination_id=d.destination_id ORDER BY display_order LIMIT 1) AS image
    FROM destinations d LEFT JOIN users u ON u.user_id=d.created_by WHERE d.status='pending' ORDER BY d.created_at`);
  res.json(r.rows);
}));

for (const [action, status] of [["approve", "approved"], ["reject", "rejected"]] as const) {
  app.post(`/api/admin/destinations/:id/${action}`, requireAuth, requireAdmin, wrap(async (req, res) => {
    const r = await pool.query("UPDATE destinations SET status=$1 WHERE destination_id=$2", [status, Number(req.params.id)]);
    if (!r.rowCount) return res.status(404).json({ error: "Not found." });
    await index.rebuild();
    res.json({ status });
  }));
}

app.get("/api/admin/stats", requireAuth, requireAdmin, wrap(async (_req, res) => {
  const r = await pool.query(`SELECT status, COUNT(*)::int AS n FROM destinations GROUP BY status`);
  res.json(r.rows);
}));

// ---------- data structures & algorithms (see DSA proposal) ----------
/** TRIE prefix search: autocomplete while typing. Empty / unknown prefix -> []. */
app.get("/api/search/suggest", (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const t0 = performance.now();
  const ids = index.trie.startsWith(q, 8);
  res.json({
    ms: +(performance.now() - t0).toFixed(4),
    results: ids.map(id => index.byId.get(id)).filter(Boolean).map(d => ({ id: d!.id, name: d!.name, country: d!.country })),
  });
});

/** HASH TABLE lookup by id: used when a card or map marker is clicked. Unknown id -> 404. */
app.get("/api/quick/:id", (req, res) => {
  const t0 = performance.now();
  const d = index.byId.get(Number(req.params.id));
  const ms = +(performance.now() - t0).toFixed(5);
  if (!d) return res.status(404).json({ error: "Place not found.", ms });
  res.json({ ...d, ms });
});

/** MIN-HEAP Top-k by likes (default k = 10). `?method=sort` uses the full-sort baseline instead. */
app.get("/api/top", (req, res) => {
  const k = Math.max(0, Math.min(100, Number(req.query.k ?? 10)));
  const method = req.query.method === "sort" ? "sort" : "heap";
  const t0 = performance.now();
  const places = method === "heap" ? heapTopK(index.list, k, byLikes) : fullSortTopK(index.list, k, byLikes);
  res.json({ method, k, ms: +(performance.now() - t0).toFixed(4), total: index.list.length, places });
});

app.get("/api/ds/stats", (_req, res) => res.json({
  places: index.byId.size, hashBuckets: index.byId.bucketCount, trieNodes: index.trie.nodeCount, buildMs: index.buildMs,
}));

/** Runs the full comparison experiment (several seconds). Cached unless ?fresh=1. */
let benchCache: unknown;
app.get("/api/bench", (req, res) => {
  // optional ?sizes=1000,20000 (at most 6 sizes, each 100..200000) for the Lab's dataset slider
  const custom = String(req.query.sizes ?? "").split(",").map(Number).filter(n => Number.isInteger(n) && n >= 100 && n <= 200_000).slice(0, 6);
  if (custom.length) return res.json(runAll(custom.sort((a, b) => a - b)));
  if (!benchCache || req.query.fresh) benchCache = runAll();
  res.json(benchCache);
});

// ---------- SQL lab (read-only, predefined) ----------
app.get("/api/sql/queries", (_req, res) => res.json({ queries: QUERIES, cases: CONSTRAINT_CASES }));

app.post("/api/sql/run", wrap(async (req, res) => {
  const q = QUERIES.find(x => x.id === Number(req.body?.id));
  if (!q) return res.status(404).json({ error: "Unknown query." });
  const t0 = performance.now();
  const r = await pool.query(q.sql);
  res.json({ ms: +(performance.now() - t0).toFixed(2), columns: r.fields.map(f => f.name), rows: r.rows });
}));

/** Runs each constraint test inside a transaction that is always rolled back. */
app.post("/api/sql/constraint", wrap(async (req, res) => {
  const c = CONSTRAINT_CASES.find(x => x.id === req.body?.id);
  if (!c) return res.status(404).json({ error: "Unknown case." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const stmt of c.sql.split(";").map(s => s.trim()).filter(Boolean)) await client.query(stmt);
    res.json({ rejected: false, message: "The INSERT was accepted (constraint did not fire)." });
  } catch (e: any) {
    res.json({ rejected: true, code: e.code, message: e.message, constraint: e.constraint ?? null });
  } finally { await client.query("ROLLBACK"); client.release(); }
}));

// ---------- static client (production) ----------
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "../../client/dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// ---------- errors ----------
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const map: Record<string, [number, string]> = {
    "23505": [409, "That record already exists."],
    "23514": [400, "A value is outside the allowed range."],
    "23503": [400, "A referenced record does not exist."],
    "23502": [400, "A required field is missing."],
    "22P02": [400, "Invalid value format."],
  };
  const m = map[err.code];
  if (!m) console.error(err);
  res.status(m ? m[0] : 500).json({ error: m ? m[1] : "Server error.", detail: err.constraint });
});

await seedIfEmpty();
await index.rebuild();
app.listen(PORT, () => console.log(`ATLAS API on http://localhost:${PORT}  (index built in ${index.buildMs} ms)`));
