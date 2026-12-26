import Policy from './base';
import Entry from '../util/entry';

// Never gives up an entry, so writes are refused once the cache is full.
class NoEviction<K = any, V = any> extends Policy<K, V> {
  constructor() {
    super('NO_EVICTION');
  }

  victim(): Entry<K, V> | null {
    return null;
  }
}

export default NoEviction;
