"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const base_1 = __importDefault(require("./base"));
// Evicts any entry. The array makes picking one fast, and the map remembers
// where each entry sits so it can be removed without searching.
class Random extends base_1.default {
    entries = [];
    position = new Map();
    constructor() {
        super('RANDOM');
    }
    onAdd(entry) {
        this.position.set(entry, this.entries.length);
        this.entries.push(entry);
    }
    onDelete(entry) {
        const index = this.position.get(entry);
        const last = this.entries.pop();
        if (last !== entry) {
            // fill the gap with the last entry
            this.entries[index] = last;
            this.position.set(last, index);
        }
        this.position.delete(entry);
    }
    victim() {
        return this.entries[Math.floor(Math.random() * this.entries.length)] || null;
    }
}
exports.default = Random;
