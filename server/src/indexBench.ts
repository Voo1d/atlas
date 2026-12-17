/**
 * Effect of an index on query time (npm run bench:index; the server with its database must be running).
 * The real likes table has only ~500 rows, too few to see a difference, so we build a temporary copy
 * with the same columns and 200,000 rows, run the same query before and after CREATE INDEX,
 * and read PostgreSQL's own "Execution Time" from EXPLAIN ANALYZE. The temp table disappears afterwards.
 */
import { pool } from "./db.js";

const ROWS = 200_000, RUNS = 15;
const QUERY = "SELECT COUNT(*) FROM likes_test WHERE destination_id = 17";

async function measure(client: import("pg").PoolClient) {
  const times: number[] = [];
  let plan = "";
  for (let i = 0; i < RUNS + 3; i++) {                      // 3 warm-up runs, not counted
    const r = await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${QUERY}`);
    const p = r.rows[0]["QUERY PLAN"][0];
    if (i >= 3) times.push(p["Execution Time"]);
    plan = p.Plan.Plans?.[0]?.["Node Type"] ?? p.Plan["Node Type"];
  }
  times.sort((a, b) => a - b);
  return { median: times[Math.floor(times.length / 2)], plan };
}

const client = await pool.connect();
try {
  await client.query(`CREATE TEMP TABLE likes_test AS
    SELECT (g % 5000) + 1 AS user_id, (g % 105) + 1 AS destination_id, now() AS created_at
    FROM generate_series(1, ${ROWS}) g`);
  await client.query("ANALYZE likes_test");
  const before = await measure(client);
  await client.query("CREATE INDEX idx_likes_test_dest ON likes_test(destination_id)");
  await client.query("ANALYZE likes_test");
  const after = await measure(client);

  console.log(`Query: ${QUERY}   (${ROWS.toLocaleString("en")} rows, median of ${RUNS} runs)`);
  console.log(`Without index: ${before.median.toFixed(2)} ms   plan: ${before.plan}`);
  console.log(`With index:    ${after.median.toFixed(2)} ms   plan: ${after.plan}`);
  console.log(`Speed-up:      ${(before.median / after.median).toFixed(1)}x`);
} finally {
  await client.query("DROP TABLE IF EXISTS likes_test");
  client.release();
  await pool.end();
}
