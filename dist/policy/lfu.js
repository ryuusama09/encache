"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const base_1 = __importDefault(require("./base"));
const dbl_1 = __importDefault(require("./dbl"));
// Least frequently used. Entries are grouped by how often they were used, and the
// victim is the least recently used entry of the lowest group.
class LFU extends base_1.default {
    uses = new Map();
    groups = new Map();
    lowest = 0;
    constructor() {
        super('LFU');
    }
    onAdd(entry) {
        this.join(entry, 1);
        this.lowest = 1;
    }
    onHit(entry) {
        const count = this.uses.get(entry);
        this.leave(entry, count);
        this.join(entry, count + 1);
        if (this.lowest === count && !this.groups.has(count)) {
            this.lowest = count + 1;
        }
    }
    onDelete(entry) {
        this.leave(entry, this.uses.get(entry));
        this.uses.delete(entry);
    }
    victim() {
        if (this.uses.size === 0) {
            return null;
        }
        if (!this.groups.has(this.lowest)) {
            // a delete emptied the lowest group, so find the next one
            this.lowest = Infinity;
            for (const count of this.groups.keys()) {
                this.lowest = Math.min(this.lowest, count);
            }
        }
        return this.groups.get(this.lowest).first();
    }
    join(entry, count) {
        let group = this.groups.get(count);
        if (!group) {
            group = new dbl_1.default();
            this.groups.set(count, group);
        }
        group.push(entry);
        this.uses.set(entry, count);
    }
    leave(entry, count) {
        const group = this.groups.get(count);
        group.remove(entry);
        if (group.empty()) {
            this.groups.delete(count);
        }
    }
}
exports.default = LFU;
