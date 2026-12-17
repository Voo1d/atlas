import { pool } from "./db.js";
import { HashTable } from "./ds/HashTable.js";
import { Trie } from "./ds/Trie.js";

export interface Dest {
  id: number; name: string; country: string; region: string | null; description: string | null;
  lat: number; lon: number; tags: string[]; primary_tag: string | null; elevation_m: number | null;
  likes: number; saves: number; avg: number; reviews: number; image: string | null;
}

/** Ranking used for Top-k: most likes first; equal likes -> smaller id first (deterministic ties). */
export const byLikes = (a: Dest, b: Dest) => b.likes - a.likes || a.id - b.id;

/**
 * In-memory index built from PostgreSQL (the database stays the source of truth).
 *   byId  : our HashTable   id -> place          (card / map-marker clicks)
 *   trie  : our Trie        name -> ids          (autocomplete)
 *   list  : array of all approved places         (input for heap Top-k, linear baseline)
 */
export class AtlasIndex {
  byId = new HashTable<number, Dest>();
  trie = new Trie();
  list: Dest[] = [];
  buildMs = 0;

  async rebuild() {
    const t0 = performance.now();
    const { rows } = await pool.query(`
      SELECT d.destination_id AS id, d.name, d.country, d.region, d.description,
             d.latitude::float AS lat, d.longitude::float AS lon,
             COALESCE(p.likes,0)::int AS likes, COALESCE(p.saves,0)::int AS saves,
             COALESCE(p.avg_rating,0)::float AS avg, COALESCE(p.review_count,0)::int AS reviews,
             COALESCE((SELECT array_agg(t.name ORDER BY t.name) FROM destination_tags dt
                       JOIN tags t USING(tag_id) WHERE dt.destination_id=d.destination_id), '{}') AS tags,
             (SELECT t.name FROM destination_tags dt JOIN tags t USING(tag_id)
               WHERE dt.destination_id=d.destination_id AND dt.is_primary LIMIT 1) AS primary_tag,
             d.elevation_m,
             (SELECT image_url FROM destination_images i WHERE i.destination_id=d.destination_id
              ORDER BY display_order LIMIT 1) AS image
      FROM destinations d LEFT JOIN destination_popularity p USING(destination_id)
      WHERE d.status='approved' ORDER BY d.destination_id`);

    const byId = new HashTable<number, Dest>();
    const trie = new Trie();
    for (const d of rows as Dest[]) {
      byId.set(d.id, d);
      trie.insert(d.name, d.id);                                   // "mount fuji"
      d.name.split(/[\s-]+/).slice(1).forEach(w => trie.insert(w, d.id)); // "fuji" also finds it
    }
    this.byId = byId; this.trie = trie; this.list = rows as Dest[];
    this.buildMs = Math.round(performance.now() - t0);
  }
}

export const index = new AtlasIndex();
