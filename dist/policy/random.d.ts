import Policy from './base';
import Entry from '../util/entry';
declare class Random<K = any, V = any> extends Policy<K, V> {
    private entries;
    private position;
    constructor();
    onAdd(entry: Entry<K, V>): void;
    onDelete(entry: Entry<K, V>): void;
    victim(): Entry<K, V> | null;
}
export default Random;
