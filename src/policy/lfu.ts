import Policy from './base';
import EntryList from './dbl';
import Entry from '../util/entry';

// Least frequently used. Entries are grouped by how often they were used, and the
// victim is the least recently used entry of the lowest group.
class LFU<K = any, V = any> extends Policy<K, V> {
  private uses = new Map<Entry<K, V>, number>();
  private groups = new Map<number, EntryList<K, V>>();
  private lowest = 0;

  constructor() {
    super('LFU');
  }

  onAdd(entry: Entry<K, V>): void {
    this.join(entry, 1);
    this.lowest = 1;
  }

  onHit(entry: Entry<K, V>): void {
    const count = this.uses.get(entry);
    this.leave(entry, count);
    this.join(entry, count + 1);
    if (this.lowest === count && !this.groups.has(count)) {
      this.lowest = count + 1;
    }
  }

  onDelete(entry: Entry<K, V>): void {
    this.leave(entry, this.uses.get(entry));
    this.uses.delete(entry);
  }

  victim(): Entry<K, V> | null {
    if (this.uses.size === 0) {
      return null;
    }
    if (!this.groups.has(this.lowest)) {
      // a delete emptied the lowest group, so find the next one
      this.lowest = Infinity;
      for (const count of this.groups.keys()) {
        this.lowest = Math.min(this.lowest, count);
      }
    }
    return this.groups.get(this.lowest).first();
  }

  private join(entry: Entry<K, V>, count: number): void {
    let group = this.groups.get(count);
    if (!group) {
      group = new EntryList<K, V>();
      this.groups.set(count, group);
    }
    group.push(entry);
    this.uses.set(entry, count);
  }

  private leave(entry: Entry<K, V>, count: number): void {
    const group = this.groups.get(count);
    group.remove(entry);
    if (group.empty()) {
      this.groups.delete(count);
    }
  }
}

export default LFU;
