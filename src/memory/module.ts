import sizeof from 'object-sizeof';
import Entry from '../util/entry';
import Policy from '../policy/base';

interface MemoryOptions<K, V> {
  limit: number;
  policy: Policy<K, V>;
  expiry?: number;      // ttl in milliseconds for every entry, 0 = never expire
  onEvict?: () => void; // called when memory drops an entry on its own
}

// Owns the data: storing, making space, deleting and expiry all happen here.
// The policy is only told what happened, and asked who should go next.
class Memory<K = string, V = any> {
  private store: Map<K, Entry<K, V>>;
  private policy: Policy<K, V>;
  private currentMemory: number;
  private ttl: number;
  private onEvict: () => void;
  public maxmemory: number;

  constructor(options: MemoryOptions<K, V>) {
    this.store = new Map<K, Entry<K, V>>();
    this.policy = options.policy;
    this.currentMemory = 0;
    this.maxmemory = options.limit;
    this.ttl = options.expiry || 0;
    this.onEvict = options.onEvict || (() => {});
  }

  getCurrentMemory(): number {
    return this.currentMemory;
  }

  getTTL(): number {
    return this.ttl;
  }

  // Applies to the entries already stored too, because they keep their write time.
  setTTL(ttl: number): void {
    this.ttl = ttl;
  }

  // The new policy has not seen the stored entries yet, so hand them over.
  setPolicy(policy: Policy<K, V>): void {
    this.policy = policy;
    for (const entry of this.store.values()) {
      policy.onAdd(entry);
    }
  }

  empty(): boolean {
    return this.store.size === 0;
  }

  has(key: K): boolean {
    const entry = this.store.get(key);
    return entry !== undefined && !this.expired(entry);
  }

  keys(): K[] {
    return Array.from(this.store.keys()).filter((key) => this.has(key));
  }

  // Could this value ever fit, even in an empty cache?
  isSafe(data: any): boolean {
    return sizeof(data) <= this.maxmemory;
  }

  get(key: K): Entry<K, V> | null {
    const entry = this.live(key);
    if (!entry) {
      return null;
    }
    this.policy.onHit(entry);
    return entry;
  }

  // Returns false if there is no way to make the value fit.
  set(key: K, value: V): boolean {
    const size = sizeof(value);
    if (size > this.maxmemory) {
      return false;
    }

    let old = this.live(key);
    if (old) {
      this.policy.onHit(old); // an overwrite counts as a use
    }

    // The old value's bytes are free to reuse, since we are replacing it.
    while (this.currentMemory - (old ? old.size : 0) + size > this.maxmemory) {
      const victim = this.policy.victim();
      if (!victim) {
        return false;
      }
      if (victim === old) {
        this.remove(old);
        old = null;
      } else {
        this.evict(victim);
      }
    }

    if (old) {
      this.currentMemory += size - old.size;
      old.value = value;
      old.size = size;
      old.created = Date.now();
      return true;
    }

    const entry: Entry<K, V> = { key, value, size, created: Date.now(), prev: null, next: null };
    this.store.set(key, entry);
    this.currentMemory += size;
    this.policy.onAdd(entry);
    return true;
  }

  delete(key: K): boolean {
    const entry = this.store.get(key);
    if (!entry) {
      return false;
    }
    this.remove(entry);
    return true;
  }

  clear(): void {
    for (const entry of this.store.values()) {
      this.remove(entry);
    }
  }

  private expired(entry: Entry<K, V>): boolean {
    return this.ttl > 0 && Date.now() - entry.created >= this.ttl;
  }

  // Finds an entry, dropping it first if its time is up.
  private live(key: K): Entry<K, V> | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (this.expired(entry)) {
      this.evict(entry);
      return null;
    }
    return entry;
  }

  private evict(entry: Entry<K, V>): void {
    this.remove(entry);
    this.onEvict();
  }

  // The only place an entry leaves, so the size and the policy's order stay right.
  private remove(entry: Entry<K, V>): void {
    this.store.delete(entry.key);
    this.currentMemory -= entry.size;
    this.policy.onDelete(entry);
  }
}

export default Memory;
