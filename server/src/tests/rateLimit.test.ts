import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit } from "../rateLimit.js";

/** Calls the limiter like Express would and reports the status it chose (200 = let through). */
function call(limiter: ReturnType<typeof rateLimit>, ip: string): number {
  let status = 200;
  const res: any = { setHeader() {}, status(s: number) { status = s; return { json() {} }; } };
  limiter({ ip } as any, res, () => {});
  return status;
}

test("rate limit: first requests pass, the one over capacity gets 429", () => {
  const lim = rateLimit("t1", 3, 0.0001); // practically no refill during the test
  assert.deepEqual([1, 2, 3, 4].map(() => call(lim, "1.1.1.1")), [200, 200, 200, 429]);
});

test("rate limit: each IP has its own bucket", () => {
  const lim = rateLimit("t2", 1, 0.0001);
  assert.equal(call(lim, "1.1.1.1"), 200);
  assert.equal(call(lim, "1.1.1.1"), 429);
  assert.equal(call(lim, "2.2.2.2"), 200);
});

test("rate limit: tokens come back over time", async () => {
  const lim = rateLimit("t3", 1, 20); // 20 tokens per second = one every 50 ms
  assert.equal(call(lim, "9.9.9.9"), 200);
  assert.equal(call(lim, "9.9.9.9"), 429);
  await new Promise(r => setTimeout(r, 80));
  assert.equal(call(lim, "9.9.9.9"), 200);
});
