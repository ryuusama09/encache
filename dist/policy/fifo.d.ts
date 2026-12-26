import Policy from './base';
import EntryList from './dbl';
import Entry from '../util/entry';
declare class FIFO<K = any, V = any> extends Policy<K, V> {
    protected order: EntryList<K, V>;
    constructor(name?: string);
    onAdd(entry: Entry<K, V>): void;
    onDelete(entry: Entry<K, V>): void;
    victim(): Entry<K, V> | null;
}
export default FIFO;
