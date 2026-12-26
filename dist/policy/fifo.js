"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const base_1 = __importDefault(require("./base"));
const dbl_1 = __importDefault(require("./dbl"));
// First in, first out. Reading or overwriting a key does not move it.
class FIFO extends base_1.default {
    order = new dbl_1.default();
    constructor(name = 'FIFO') {
        super(name);
    }
    onAdd(entry) {
        this.order.push(entry);
    }
    onDelete(entry) {
        this.order.remove(entry);
    }
    victim() {
        return this.order.first();
    }
}
exports.default = FIFO;
