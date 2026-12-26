import Entry from '../util/entry';
declare abstract class Policy<K = any, V = any> {
    private name;
    constructor(name: string);
    type(): string;
    onAdd(_entry: Entry<K, V>): void;
    onHit(_entry: Entry<K, V>): void;
    onDelete(_entry: Entry<K, V>): void;
    abstract victim(): Entry<K, V> | null;
}
export default Policy;
