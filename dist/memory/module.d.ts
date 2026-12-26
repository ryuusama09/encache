import Entry from '../util/entry';
import Policy from '../policy/base';
interface MemoryOptions<K, V> {
    limit: number;
    policy: Policy<K, V>;
    expiry?: number;
    onEvict?: () => void;
}
declare class Memory<K = string, V = any> {
    private store;
    private policy;
    private currentMemory;
    private ttl;
    private onEvict;
    maxmemory: number;
    constructor(options: MemoryOptions<K, V>);
    getCurrentMemory(): number;
    getTTL(): number;
    setTTL(ttl: number): void;
    setPolicy(policy: Policy<K, V>): void;
    empty(): boolean;
    has(key: K): boolean;
    keys(): K[];
    isSafe(data: any): boolean;
    get(key: K): Entry<K, V> | null;
    set(key: K, value: V): boolean;
    delete(key: K): boolean;
    clear(): void;
    private expired;
    private live;
    private evict;
    private remove;
}
export default Memory;
