import FIFO from './fifo';
import LRU from './lru';
import LFU from './lfu';
import TTL from './ttl';
import Random from './random';
import NoEviction from './noEviction';
import Policy from './base';

class PolicyFactory {
  static create(type?: any): Policy {
    if(type === undefined || type === null) {
      return new FIFO();
    }
    switch (type ) {
      case 'FIFO':
        return new FIFO();
      case 'LRU':
        return new LRU();
      case 'LFU':
        return new LFU();
      case 'TTL':
        return new TTL();
      case 'RANDOM':
        return new Random();
      case 'NO_EVICTION':
        return new NoEviction();
      case '' :
        return new FIFO();
      default:
        throw new Error('Invalid policy. Please choose from FIFO, LRU, LFU, TTL, RANDOM, NO_EVICTION');
    }
  }
}

export default PolicyFactory;
