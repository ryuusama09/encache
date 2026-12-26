import Policy from './base';
import Entry from '../util/entry';

// Evicts any entry. The array makes picking one fast, and the map remembers
// where each entry sits so it can be removed without searching.
class Random<K = any, V = any> extends Policy<K, V> {
  private entries: Entry<K, V>[] = [];
  private position = new Map<Entry<K, V>, number>();

  constructor() {
    super('RANDOM');
  }

  onAdd(entry: Entry<K, V>): void {
    this.position.set(entry, this.entries.length);
    this.entries.push(entry);
  }

  onDelete(entry: Entry<K, V>): void {
    const index = this.position.get(entry);
    const last = this.entries.pop();
    if (last !== entry) {
      // fill the gap with the last entry
      this.entries[index] = last;
      this.position.set(last, index);
    }
    this.position.delete(entry);
  }

  victim(): Entry<K, V> | null {
    return this.entries[Math.floor(Math.random() * this.entries.length)] || null;
  }
}

export default Random;
