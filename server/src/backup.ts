/**
 * Backup and recovery of the ATLAS database (the server with its database must be running).
 *   npm run backup              -> writes every table to backups/atlas-<date>.json
 *   npm run restore [file]      -> puts that backup back (the newest one if no file is given)
 * The restore runs in ONE transaction: if any row fails, ROLLBACK leaves the database as it was.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../backups");
// parents before children, so foreign keys are satisfied when rows are inserted again
const TABLES = ["users", "destinations", "destination_images", "tags", "destination_tags", "likes", "favorites",
  "reviews", "destination_best_months", "visits", "collections", "collection_items"];

async function backup() {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = (await pool.query(`SELECT * FROM ${t}`)).rows;
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `atlas-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(file, JSON.stringify({ created: new Date(), tables: data }));
  for (const t of TABLES) console.log(`${t.padEnd(24)} ${data[t].length} rows`);
  console.log(`Backup written: ${file}`);
}

async function restore(arg?: string) {
  const file = arg ?? path.join(dir, fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().at(-1)!);
  const { tables } = JSON.parse(fs.readFileSync(file, "utf8")) as { tables: Record<string, unknown[]> };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`);
    for (const t of TABLES) {
      // json_populate_recordset turns the JSON array back into rows of table t
      await client.query(`INSERT INTO ${t} SELECT * FROM json_populate_recordset(NULL::${t}, $1)`, [JSON.stringify(tables[t] ?? [])]);
      console.log(`${t.padEnd(24)} ${(tables[t] ?? []).length} rows`);
    }
    // SERIAL counters continue after the highest restored id, so new rows do not collide
    const serials = await client.query(`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_default LIKE 'nextval%'`);
    for (const { table_name: t, column_name: c } of serials.rows)
      await client.query(`SELECT setval(pg_get_serial_sequence('${t}', '${c}'), COALESCE((SELECT MAX(${c}) FROM ${t}), 0) + 1, false)`);
    await client.query("COMMIT");
    console.log(`Restored from: ${file}`);
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("Restore failed, nothing was changed:", (e as Error).message);
    process.exitCode = 1;
  } finally { client.release(); }
}

const [cmd, arg] = process.argv.slice(2);
await (cmd === "restore" ? restore(arg) : backup());
await pool.end();
