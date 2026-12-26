import Entry from '../util/entry';

// Doubly linked list that uses the entries themselves as nodes, so adding and
// removing never has to search. Oldest entry at the head, newest at the tail.
class EntryList<K, V> {
  private head: Entry<K, V> | null = null;
  private tail: Entry<K, V> | null = null;

  first(): Entry<K, V> | null {
    return this.head;
  }

  empty(): boolean {
    return this.head === null;
  }

  push(entry: Entry<K, V>): void {
    entry.prev = this.tail;
    entry.next = null;
    if (this.tail) {
      this.tail.next = entry;
    } else {
      this.head = entry;
    }
    this.tail = entry;
  }

  remove(entry: Entry<K, V>): void {
    if (entry.prev) {
      entry.prev.next = entry.next;
    } else {
      this.head = entry.next;
    }
    if (entry.next) {
      entry.next.prev = entry.prev;
    } else {
      this.tail = entry.prev;
    }
    entry.prev = null;
    entry.next = null;
  }
}

export default EntryList;
