/**
 * Binary min-heap stored in an array. push/pop O(log n), peek O(1).
 * "Min" is defined by the `less` function you pass in.
 */
export class MinHeap<T> {
  private a: T[] = [];
  constructor(private readonly less: (x: T, y: T) => boolean) {}
  get size() { return this.a.length; }
  peek(): T | undefined { return this.a[0]; }

  push(v: T): void {
    this.a.push(v);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(this.a[i], this.a[p])) break;
      [this.a[i], this.a[p]] = [this.a[p], this.a[i]];
      i = p;
    }
  }

  pop(): T | undefined {
    if (!this.a.length) return undefined;
    const top = this.a[0];
    const last = this.a.pop()!;
    if (this.a.length) {
      this.a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.a.length && this.less(this.a[l], this.a[m])) m = l;
        if (r < this.a.length && this.less(this.a[r], this.a[m])) m = r;
        if (m === i) break;
        [this.a[i], this.a[m]] = [this.a[m], this.a[i]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Heap Top-k selection. `rank(a, b) < 0` means a ranks BEFORE b (is better).
 * The heap keeps the k best items seen so far; its root is the WORST of them, so a new item
 * only enters if it beats the root.
 * Time O(n log k + k log k), extra space O(k).
 */
export function heapTopK<T>(items: T[], k: number, rank: (a: T, b: T) => number): T[] {
  if (k <= 0) return [];
  const heap = new MinHeap<T>((x, y) => rank(x, y) > 0); // root = worst kept item
  for (const it of items) {
    if (heap.size < k) heap.push(it);
    else if (rank(it, heap.peek()!) < 0) { heap.pop(); heap.push(it); }
  }
  const out: T[] = [];
  while (heap.size) out.push(heap.pop()!); // worst first
  return out.reverse(); // best first
}

/** Baseline: sort everything, take the first k. Time O(n log n), extra space O(n). */
export function fullSortTopK<T>(items: T[], k: number, rank: (a: T, b: T) => number): T[] {
  if (k <= 0) return [];
  return items.slice().sort(rank).slice(0, k);
}
