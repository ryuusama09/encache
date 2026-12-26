"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const base_1 = __importDefault(require("./base"));
// Never gives up an entry, so writes are refused once the cache is full.
class NoEviction extends base_1.default {
    constructor() {
        super('NO_EVICTION');
    }
    victim() {
        return null;
    }
}
exports.default = NoEviction;
