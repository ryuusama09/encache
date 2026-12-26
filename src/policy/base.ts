import Entry from '../util/entry';

// A policy only keeps the order of the entries. It never touches the stored data:
// Memory tells it what happened (onAdd, onHit, onDelete) and asks who goes next (victim).
abstract class Policy<K = any, V = any> {
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  type(): string {
    return this.name;
  }

  onAdd(_entry: Entry<K, V>): void {}
  onHit(_entry: Entry<K, V>): void {}
  onDelete(_entry: Entry<K, V>): void {}

  // The entry to evict next, or null if nothing may be evicted.
  abstract victim(): Entry<K, V> | null;
}

export default Policy;
