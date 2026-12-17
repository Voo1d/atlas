export interface User { id: number; name: string; role: "user" | "admin" }
export interface Dest {
  id: number; name: string; country: string; region: string | null; description: string;
  lat: number; lon: number; status: string; likes: number; saves: number; avg: number; reviews: number;
  tags: string[]; image: string | null; liked?: boolean; saved?: boolean; visited?: boolean; submitted_by?: string;
  category?: string | null; continent?: string | null; elevation_m?: number | null; best_months?: number[];
}
export interface Photo { url: string; credit: string | null; license: string | null; source: string | null }
export interface Review { review_id: number; rating: number; comment: string; created_at: string; full_name: string; user_id: number }
export interface Detail extends Dest {
  images: string[]; photos: Photo[]; reviewList: Review[];
  nearby: { id: number; name: string; country: string; image: string | null; km: number }[];
  similar: Dest[];
}
export interface Collection { id: number; name: string; created_at: string; items: number[]; covers: string[] }

let token: string | null = localStorage.getItem("atlas_token");
export const setToken = (t: string | null) => {
  token = t;
  if (t) localStorage.setItem("atlas_token", t); else localStorage.removeItem("atlas_token");
};

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch("/api" + path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Photos are stored as /photos/{id}-{k}.jpg (1600 px) with a 640 px sibling for cards and thumbnails. */
export const thumb = (url?: string | null) => (url && /^\/photos\/.+\.jpg$/.test(url) ? url.replace(/\.jpg$/, "-640.jpg") : url ?? null);

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Compact month ranges, e.g. [11,12,1,2] -> "Nov – Feb", [3,4,5,9,10] -> "Mar – May, Sep – Oct". */
export function monthRanges(months: number[] = []): string {
  if (!months.length) return "";
  const set = new Set(months);
  const runs: [number, number][] = [];
  for (let m = 1; m <= 12; m++) {
    if (set.has(m) && !set.has(m === 1 ? 12 : m - 1)) {
      let e = m;
      while (set.has(e === 12 ? 1 : e + 1) && (e === 12 ? 1 : e + 1) !== m) e = e === 12 ? 1 : e + 1;
      runs.push([m, e]);
    }
  }
  if (!runs.length) return "All year";
  return runs.map(([a, b]) => (a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]} – ${MONTHS[b - 1]}`)).join(", ");
}

export const fmtCoord = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;

export const label = (tag?: string | null) => (tag ? tag.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "");
