import Entry from '../util/entry';
declare class EntryList<K, V> {
    private head;
    private tail;
    first(): Entry<K, V> | null;
    empty(): boolean;
    push(entry: Entry<K, V>): void;
    remove(entry: Entry<K, V>): void;
}
export default EntryList;
