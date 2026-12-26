interface Entry<K, V> {
    key: K;
    value: V;
    size: number;
    created: number;
    prev?: Entry<K, V> | null;
    next?: Entry<K, V> | null;
}
export default Entry;
