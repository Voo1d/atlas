/**
 * Hash table with separate chaining and automatic resizing.
 * Average O(1) get/set/delete, worst case O(n). Space O(n + m) for m buckets.
 */
type Entry<K, V> = { key: K; value: V; next: Entry<K, V> | null };

export class HashTable<K extends string | number, V> {
  private buckets: (Entry<K, V> | null)[];
  private count = 0;
  constructor(initialBuckets = 16, private readonly maxLoad = 0.75) {
    this.buckets = new Array(initialBuckets).fill(null);
  }

  /** djb2 string hash (numbers are converted to strings). */
  private hash(key: K): number {
    const s = String(key);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return Math.abs(h) % this.buckets.length;
  }

  get size() { return this.count; }
  get bucketCount() { return this.buckets.length; }

  set(key: K, value: V): void {
    const i = this.hash(key);
    for (let e = this.buckets[i]; e; e = e.next) {
      if (e.key === key) { e.value = value; return; }
    }
    this.buckets[i] = { key, value, next: this.buckets[i] };
    this.count++;
    if (this.count / this.buckets.length > this.maxLoad) this.resize();
  }

  get(key: K): V | undefined {
    for (let e = this.buckets[this.hash(key)]; e; e = e.next) if (e.key === key) return e.value;
    return undefined;
  }

  has(key: K): boolean { return this.get(key) !== undefined; }

  delete(key: K): boolean {
    const i = this.hash(key);
    let prev: Entry<K, V> | null = null;
    for (let e = this.buckets[i]; e; prev = e, e = e.next) {
      if (e.key === key) {
        if (prev) prev.next = e.next; else this.buckets[i] = e.next;
        this.count--;
        return true;
      }
    }
    return false;
  }

  /** Doubles the bucket array and re-inserts everything: O(n), amortised O(1) per insert. */
  private resize() {
    const old = this.buckets;
    this.buckets = new Array(old.length * 2).fill(null);
    this.count = 0;
    for (const head of old) for (let e = head; e; e = e.next) this.set(e.key, e.value);
  }

  *entries(): IterableIterator<[K, V]> {
    for (const head of this.buckets) for (let e = head; e; e = e.next) yield [e.key, e.value];
  }
}
