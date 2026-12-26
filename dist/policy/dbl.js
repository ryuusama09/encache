"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Doubly linked list that uses the entries themselves as nodes, so adding and
// removing never has to search. Oldest entry at the head, newest at the tail.
class EntryList {
    head = null;
    tail = null;
    first() {
        return this.head;
    }
    empty() {
        return this.head === null;
    }
    push(entry) {
        entry.prev = this.tail;
        entry.next = null;
        if (this.tail) {
            this.tail.next = entry;
        }
        else {
            this.head = entry;
        }
        this.tail = entry;
    }
    remove(entry) {
        if (entry.prev) {
            entry.prev.next = entry.next;
        }
        else {
            this.head = entry.next;
        }
        if (entry.next) {
            entry.next.prev = entry.prev;
        }
        else {
            this.tail = entry.prev;
        }
        entry.prev = null;
        entry.next = null;
    }
}
exports.default = EntryList;
