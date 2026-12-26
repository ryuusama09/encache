import Policy from './base';
import Entry from '../util/entry';
declare class NoEviction<K = any, V = any> extends Policy<K, V> {
    constructor();
    victim(): Entry<K, V> | null;
}
export default NoEviction;
