import FIFO from './fifo';
import Entry from '../util/entry';
declare class LRU<K = any, V = any> extends FIFO<K, V> {
    constructor();
    onHit(entry: Entry<K, V>): void;
}
export default LRU;
