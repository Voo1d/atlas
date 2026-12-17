/**
 * Trie (prefix tree) for autocomplete.
 *  - insert:        O(L) time, O(L) space (L = length of the word)
 *  - startsWith:    O(p + m) time (p = prefix length, m = nodes visited under the prefix)
 */
class TrieNode {
  children = new Map<string, TrieNode>();
  ids: number[] = []; // ids of places whose indexed word ends at this node (duplicates allowed)
}

export class Trie {
  private root = new TrieNode();
  nodeCount = 1;

  insert(word: string, id: number): void {
    let n = this.root;
    for (const ch of word.toLowerCase()) {
      let c = n.children.get(ch);
      if (!c) { c = new TrieNode(); n.children.set(ch, c); this.nodeCount++; }
      n = c;
    }
    if (!n.ids.includes(id)) n.ids.push(id);
  }

  /** Ids of all words starting with `prefix` (empty prefix => []), at most `limit`. */
  startsWith(prefix: string, limit = Infinity): number[] {
    if (!prefix) return [];
    let n = this.root;
    for (const ch of prefix.toLowerCase()) {
      const c = n.children.get(ch);
      if (!c) return [];
      n = c;
    }
    const out = new Set<number>();
    const stack: TrieNode[] = [n]; // iterative DFS under the prefix node
    while (stack.length && out.size < limit) {
      const cur = stack.pop()!;
      for (const id of cur.ids) { out.add(id); if (out.size >= limit) break; }
      for (const child of cur.children.values()) stack.push(child);
    }
    return [...out];
  }
}
