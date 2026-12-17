import type { NextFunction, Request, Response } from "express";
import { HashTable } from "./ds/HashTable.js";

/**
 * Token-bucket rate limiter.
 * Every client (by IP address) has a bucket of `capacity` tokens. Each request takes one token;
 * tokens come back at `refillPerSec`. An empty bucket means the request is refused with 429.
 * The buckets live in our own HashTable (key = "name:ip"), so finding a client's bucket is O(1).
 */
type Bucket = { tokens: number; last: number };

export function rateLimit(name: string, capacity: number, refillPerSec: number) {
  const buckets = new HashTable<string, Bucket>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const b = buckets.get(key) ?? { tokens: capacity, last: now };
    // refill for the time that passed since the last request, never above capacity
    b.tokens = Math.min(capacity, b.tokens + ((now - b.last) / 1000) * refillPerSec);
    b.last = now;
    if (b.tokens < 1) {
      const wait = Math.ceil((1 - b.tokens) / refillPerSec);
      buckets.set(key, b);
      res.setHeader("Retry-After", String(wait));
      return res.status(429).json({ error: `Too many attempts. Please wait ${wait} s and try again.` });
    }
    b.tokens -= 1;
    buckets.set(key, b);
    next();
  };
}

/** Logins: 5 attempts at once, then 1 more every 12 s (5 per minute). Stops password guessing. */
export const loginLimit = rateLimit("login", 5, 5 / 60);
/** New accounts: 3 at once, then 1 every 20 s (3 per minute). */
export const registerLimit = rateLimit("register", 3, 3 / 60);
/** Suggesting a place: 5 at once, then 1 every 12 s (5 per minute). */
export const submitLimit = rateLimit("submit", 5, 5 / 60);
