/**
 * Dev launcher: if DATABASE_URL is not set, starts a local embedded PostgreSQL (no Docker needed),
 * creates the "atlas" database, applies schema + seed data on first run, then starts the API.
 */
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

if (!process.env.DATABASE_URL) {
  const dataDir = path.join(here, "../.pgdata");
  const pgServer = new EmbeddedPostgres({
    databaseDir: dataDir, user: "postgres", password: "postgres", port: 5433, persistent: true,
    // UTF8 regardless of the Windows locale, so names and photo credits like "Vatnajökull" fit.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });
  const fresh = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) await pgServer.initialise();
  await pgServer.start();
  if (fresh) await pgServer.createDatabase("atlas");
  const stop = async () => { await pgServer.stop(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  console.log("Embedded PostgreSQL running on port 5433");
}

await import("./index.js");
