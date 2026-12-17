# ATLAS — a community atlas of natural places

Final project for two courses at Central Asian University (Fall 2026):
**Data Structures and Algorithm Analysis** and **Database Systems and Application Development**.
Author: Toxirov Ibroxim (250108, CS1-25).

People can search and filter natural places, see them on a map and a 3D globe, like, save and review them,
make collections and suggest new places. An admin approves every new place before it becomes public.

| Course | What is in the project |
|---|---|
| **Database Systems** | PostgreSQL, 12 tables in 3NF, PK / FK / UNIQUE / CHECK, 8 indexes, a view, transactions, CRUD, roles, bcrypt + JWT, rate limiting, backup and restore |
| **Data Structures** | My own **Trie**, **hash table** and **min-heap** (no libraries), compared with linear scan / full sort on 1,000 – 100,000 items |

## How to run

Needs Node.js 20+. No separate PostgreSQL install is needed: the server starts an embedded PostgreSQL.

```powershell
cd server
npm install
npm run dev        # embedded PostgreSQL (port 5433) + API (port 4000); creates the schema and sample data on first run
```
```powershell
cd client
npm install
npm run dev        # http://localhost:5173
```

Demo accounts (sample data only): `admin@atlas.dev / admin123`, `nilufar.hasanova@atlas.dev / password123`.

To use your own PostgreSQL, set `DATABASE_URL` and run `npm start` in `server/`.

### Other commands (in `server/`)

| Command | What it does |
|---|---|
| `npm test` | 18 automated tests (data structures + rate limiting) |
| `npm run bench` | Trie vs linear scan, heap vs full sort, hash vs array on 1k–100k items |
| `npm run bench:index` | Query time with and without an index (200,000 test rows) |
| `npm run backup` / `npm run restore` | Save all tables to a JSON file / load them back in one transaction |

## Where things are

| Path | What is inside |
|---|---|
| `server/db/schema.sql` | Tables, constraints, indexes, view |
| `server/db/migrations.sql` | Brings an older database up to the current schema |
| `server/src/index.ts` | REST API: auth, places, likes, collections, reviews, suggest, admin, Lab |
| `server/src/ds/Trie.ts` | Trie: `insert` O(L), `startsWith` O(p + m) |
| `server/src/ds/HashTable.ts` | Hash table with chaining and resize: average O(1) |
| `server/src/ds/MinHeap.ts` | Min-heap, `heapTopK` O(n log k), `fullSortTopK` O(n log n) baseline |
| `server/src/atlasIndex.ts` | Builds the Trie and hash table from PostgreSQL |
| `server/src/rateLimit.ts` | Token bucket rate limiting (login, register, suggest) |
| `server/src/bench.ts`, `indexBench.ts` | Experiments |
| `server/src/tests/` | Tests |
| `server/src/sqlLab.ts` | Main SQL queries and constraint tests (Lab page) |
| `client/src/` | React + TypeScript website |
| `docs/` | Project report and presentation |

## Notes

* Map tiles (CARTO / OpenStreetMap) need an internet connection.
* Photo credits (author, licence, source) are stored in `destination_images` and shown on the Credits page.
* The project runs locally; it is not deployed yet.
