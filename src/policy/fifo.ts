import Policy from './base';
import EntryList from './dbl';
import Entry from '../util/entry';

// First in, first out. Reading or overwriting a key does not move it.
class FIFO<K = any, V = any> extends Policy<K, V> {
  protected order = new EntryList<K, V>();

  constructor(name = 'FIFO') {
    super(name);
  }

  onAdd(entry: Entry<K, V>): void {
    this.order.push(entry);
  }

  onDelete(entry: Entry<K, V>): void {
    this.order.remove(entry);
  }

  victim(): Entry<K, V> | null {
    return this.order.first();
  }
}

export default FIFO;
