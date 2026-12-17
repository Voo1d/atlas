/**
 * Correctness tests for the three data structures, including the edge cases listed in the DSA proposal:
 * empty search, unknown name, duplicate names, non-existent id, equal likes, fewer than 10 places.
 * Run: npm test
 */
import test from "node:test";
import assert from "node:assert/strict";
import { Trie } from "../ds/Trie.js";
import { HashTable } from "../ds/HashTable.js";
import { fullSortTopK, heapTopK } from "../ds/MinHeap.js";

type P = { id: number; likes: number };
const rank = (a: P, b: P) => b.likes - a.likes || a.id - b.id;

function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// ---------- Trie ----------
test("Trie: finds every name with the prefix, case-insensitive", () => {
  const t = new Trie();
  t.insert("Mount Fuji", 1); t.insert("Mount Bromo", 2); t.insert("Moraine Lake", 3); t.insert("Uluru", 4);
  assert.deepEqual(t.startsWith("mou").sort(), [1, 2]);
  assert.deepEqual(t.startsWith("MO").sort(), [1, 2, 3]);
  assert.deepEqual(t.startsWith("uluru"), [4]);
});
test("Trie: empty search returns nothing", () => {
  const t = new Trie(); t.insert("Uluru", 1);
  assert.deepEqual(t.startsWith(""), []);
});
test("Trie: unknown name returns nothing", () => {
  const t = new Trie(); t.insert("Uluru", 1);
  assert.deepEqual(t.startsWith("zzz"), []);
  assert.deepEqual(t.startsWith("uluruu"), []);
});
test("Trie: duplicate names keep both ids; same id twice is stored once", () => {
  const t = new Trie();
  t.insert("Blue Lake", 1); t.insert("Blue Lake", 2); t.insert("Blue Lake", 2);
  assert.deepEqual(t.startsWith("blue").sort(), [1, 2]);
});
test("Trie: limit is respected", () => {
  const t = new Trie();
  for (let i = 0; i < 20; i++) t.insert("lake" + i, i);
  assert.equal(t.startsWith("lake", 5).length, 5);
});
test("Trie equals linear scan on 5,000 random names", () => {
  const rand = rng(3), letters = "abcde";
  const names = Array.from({ length: 5000 }, () => Array.from({ length: 2 + Math.floor(rand() * 6) }, () => letters[Math.floor(rand() * 5)]).join(""));
  const t = new Trie(); names.forEach((n, i) => t.insert(n, i));
  for (const p of ["a", "ab", "abc", "eed", "zz", "bbbb"]) {
    const lin = names.map((n, i) => (n.startsWith(p) ? i : -1)).filter(i => i >= 0);
    assert.deepEqual(t.startsWith(p).sort((a, b) => a - b), lin);
  }
});

// ---------- Hash table ----------
test("HashTable: set / get / overwrite / delete", () => {
  const h = new HashTable<number, string>();
  h.set(1, "a"); h.set(2, "b"); h.set(1, "c");
  assert.equal(h.get(1), "c"); assert.equal(h.size, 2);
  assert.equal(h.delete(2), true); assert.equal(h.get(2), undefined); assert.equal(h.size, 1);
});
test("HashTable: id that does not exist -> undefined; delete -> false", () => {
  const h = new HashTable<number, string>();
  assert.equal(h.get(999), undefined); assert.equal(h.delete(999), false);
});
test("HashTable: resizes and keeps every key (collisions handled by chaining)", () => {
  const h = new HashTable<number, number>(2);
  for (let i = 0; i < 10_000; i++) h.set(i, i * 2);
  assert.equal(h.size, 10_000);
  assert.ok(h.bucketCount > 2);
  for (let i = 0; i < 10_000; i += 97) assert.equal(h.get(i), i * 2);
});
test("HashTable: forced collisions still work", () => {
  const h = new HashTable<string, number>(1, 1e9); // one bucket, never resizes -> everything collides
  ["a", "b", "c", "d"].forEach((k, i) => h.set(k, i));
  assert.equal(h.get("c"), 2); h.delete("b"); assert.equal(h.get("b"), undefined); assert.equal(h.get("d"), 3);
});

// ---------- Heap Top-k ----------
const mk = (likes: number[]): P[] => likes.map((l, id) => ({ id, likes: l }));
test("Heap Top-k: returns best k, best first", () => {
  const r = heapTopK(mk([5, 9, 1, 7, 3, 8]), 3, rank);
  assert.deepEqual(r.map(p => p.likes), [9, 8, 7]);
});
test("Heap Top-k: equal likes are tie-broken by id deterministically", () => {
  const r = heapTopK(mk([4, 4, 4, 4, 4]), 3, rank);
  assert.deepEqual(r.map(p => p.id), [0, 1, 2]);
});
test("Heap Top-k: fewer than k places returns all of them, sorted", () => {
  const r = heapTopK(mk([2, 9, 5]), 10, rank);
  assert.deepEqual(r.map(p => p.likes), [9, 5, 2]);
});
test("Heap Top-k: empty input and k = 0", () => {
  assert.deepEqual(heapTopK([], 10, rank), []);
  assert.deepEqual(heapTopK(mk([1, 2]), 0, rank), []);
});
test("Heap Top-10 equals full-sort Top-10 on random data (with many ties)", () => {
  const rand = rng(9);
  for (const n of [1, 9, 10, 11, 100, 5000]) {
    const data = mk(Array.from({ length: n }, () => Math.floor(rand() * 20)));
    assert.deepEqual(heapTopK(data, 10, rank), fullSortTopK(data, 10, rank), `n=${n}`);
  }
});
