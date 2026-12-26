import FIFO from './fifo';
import Entry from '../util/entry';

// Least recently used: FIFO, except that using a key makes it the newest again.
class LRU<K = any, V = any> extends FIFO<K, V> {
  constructor() {
    super('LRU');
  }

  onHit(entry: Entry<K, V>): void {
    this.order.remove(entry);
    this.order.push(entry);
  }
}

export default LRU;
