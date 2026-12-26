"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fifo_1 = __importDefault(require("./fifo"));
// Least recently used: FIFO, except that using a key makes it the newest again.
class LRU extends fifo_1.default {
    constructor() {
        super('LRU');
    }
    onHit(entry) {
        this.order.remove(entry);
        this.order.push(entry);
    }
}
exports.default = LRU;
