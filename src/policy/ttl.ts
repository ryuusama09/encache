import FIFO from './fifo';

// Expiry itself lives in Memory and works with every policy.
// When space is needed before anything expires, this one evicts in FIFO order.
class TTL<K = any, V = any> extends FIFO<K, V> {
  constructor() {
    super('TTL');
  }
}

export default TTL;
