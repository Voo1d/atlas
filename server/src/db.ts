import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "node:url";
import { PLACES } from "../db/places.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/atlas";

export const pool = new pg.Pool({ connectionString: DATABASE_URL });

/** Deterministic PRNG so the seed is reproducible. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export async function applySchema() {
  const sql = fs.readFileSync(path.join(here, "../db/schema.sql"), "utf8");
  await pool.query(sql);
}

export async function seedIfEmpty() {
  const { rows } = await pool.query("SELECT to_regclass('public.users') AS t");
  if (!rows[0].t) await applySchema();
  await pool.query(fs.readFileSync(path.join(here, "../db/migrations.sql"), "utf8"));
  const c = await pool.query("SELECT COUNT(*)::int AS n FROM users");
  const fresh = c.rows[0].n === 0;
  if (fresh) await seed();
  await applyDestinationData();
  return fresh;
}

const DATA = path.join(here, "../../data");
type PhotoRow = { url: string; credit: string; license: string; source: string };

/**
 * Loads accurate photographs (with author, licence and source page), elevation and best months from
 * data/photos.json and data/geo.json onto the seeded destinations, matched by name. Idempotent:
 * photos are replaced only while a destination still has uncredited (placeholder) images.
 */
export async function applyDestinationData() {
  const read = <T,>(f: string): Record<string, T> =>
    fs.existsSync(path.join(DATA, f)) ? JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")) : {};
  const photos = read<PhotoRow[]>("photos.json");
  const geo = read<{ elevation_m: number | null; best_months: number[] }>("geo.json");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const [name, rows] of Object.entries(photos)) {
      if (!rows.length) continue;
      const d = await client.query("SELECT destination_id FROM destinations WHERE name=$1", [name]);
      if (!d.rowCount) continue;
      const id = d.rows[0].destination_id;
      // Replace the place's photos only when they differ from the curated list (same files, same order).
      const cur = await client.query(
        "SELECT image_url, credit FROM destination_images WHERE destination_id=$1 ORDER BY display_order", [id]);
      const same = cur.rowCount === rows.length && cur.rows.every((c, i) => c.image_url === rows[i].url && c.credit === rows[i].credit);
      if (same) continue;
      await client.query("DELETE FROM destination_images WHERE destination_id=$1", [id]);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        await client.query(
          "INSERT INTO destination_images(destination_id,image_url,display_order,credit,license,source_url) VALUES ($1,$2,$3,$4,$5,$6)",
          [id, r.url, i, r.credit, r.license, r.source]);
      }
    }
    for (const [name, g] of Object.entries(geo)) {
      const d = await client.query("UPDATE destinations SET elevation_m=$2 WHERE name=$1 RETURNING destination_id", [name, g.elevation_m]);
      if (!d.rowCount) continue;
      for (const m of g.best_months) {
        await client.query("INSERT INTO destination_best_months VALUES ($1,$2) ON CONFLICT DO NOTHING", [d.rows[0].destination_id, m]);
      }
    }
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}

export async function seed() {
  const rand = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const hash = bcrypt.hashSync("password123", 8);
  const adminHash = bcrypt.hashSync("admin123", 8);

  const names = ["Ibrohim Toxirov", "Shoxruh Abdullayev", "Aziza Karimova", "Jasur Rakhimov", "Malika Yusupova",
    "Timur Sadikov", "Dilnoza Aliyeva", "Bekzod Nazarov", "Sevara Ismoilova", "Otabek Umarov", "Nilufar Hasanova"];
  await pool.query("INSERT INTO users(full_name,email,password_hash,role) VALUES ($1,$2,$3,'admin')",
    ["Atlas Admin", "admin@atlas.dev", adminHash]);
  for (const n of names) {
    const email = n.toLowerCase().replace(/[^a-z ]/g, "").replace(" ", ".") + "@atlas.dev";
    await pool.query("INSERT INTO users(full_name,email,password_hash) VALUES ($1,$2,$3)", [n, email, hash]);
  }
  const userCount = names.length + 1;

  const tagIds = new Map<string, number>();
  const allTags = new Set<string>();
  PLACES.forEach(p => p.split("|")[5].split(",").forEach(t => allTags.add(t)));
  for (const t of [...allTags].sort()) {
    const r = await pool.query("INSERT INTO tags(name) VALUES ($1) RETURNING tag_id", [t]);
    tagIds.set(t, r.rows[0].tag_id);
  }

  const comments = ["Absolutely breathtaking.", "Worth every kilometre.", "Crowded but magical.", "Go at sunrise!",
    "Bring good boots.", "Photos do not do it justice.", "A bit remote, but unforgettable.", "Perfect for a weekend trip."];

  for (let i = 0; i < PLACES.length; i++) {
    const [name, country, region, lat, lon, tags, desc] = PLACES[i].split("|");
    // last 3 are pending, the one before is rejected, to demo moderation
    const status = i >= PLACES.length - 3 ? "pending" : i === PLACES.length - 4 ? "rejected" : "approved";
    const owner = 2 + Math.floor(rand() * (userCount - 1));
    const d = await pool.query(
      `INSERT INTO destinations(created_by,name,country,region,description,latitude,longitude,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING destination_id`,
      [owner, name, country, region, desc, lat, lon, status]);
    const id = d.rows[0].destination_id;
    for (let k = 0; k < 3; k++) {
      await pool.query("INSERT INTO destination_images(destination_id,image_url,display_order) VALUES ($1,$2,$3)",
        [id, `https://picsum.photos/seed/atlas-${id}-${k}/1000/650`, k]);
    }
    for (const t of tags.split(",")) {
      await pool.query("INSERT INTO destination_tags VALUES ($1,$2)", [id, tagIds.get(t)]);
    }
    if (status !== "approved") continue;
    for (let u = 1; u <= userCount; u++) {
      const r = rand();
      if (r < 0.45) await pool.query("INSERT INTO likes(user_id,destination_id) VALUES ($1,$2)", [u, id]);
      if (rand() < 0.2) await pool.query("INSERT INTO favorites(user_id,destination_id) VALUES ($1,$2)", [u, id]);
      if (rand() < 0.3) {
        await pool.query("INSERT INTO reviews(user_id,destination_id,rating,comment) VALUES ($1,$2,$3,$4)",
          [u, id, 3 + Math.floor(rand() * 3), pick(comments)]);
      }
    }
  }
}
