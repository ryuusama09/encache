interface Entry<K, V> {
  key: K;
  value: V;
  size: number;    // bytes counted when the value was stored
  created: number; // when the value was last written, used for the ttl
  prev?: Entry<K, V> | null;
  next?: Entry<K, V> | null;
}

export default Entry;
