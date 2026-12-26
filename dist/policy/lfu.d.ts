import Policy from './base';
import Entry from '../util/entry';
declare class LFU<K = any, V = any> extends Policy<K, V> {
    private uses;
    private groups;
    private lowest;
    constructor();
    onAdd(entry: Entry<K, V>): void;
    onHit(entry: Entry<K, V>): void;
    onDelete(entry: Entry<K, V>): void;
    victim(): Entry<K, V> | null;
    private join;
    private leave;
}
export default LFU;
