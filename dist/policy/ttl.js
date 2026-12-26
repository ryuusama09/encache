"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fifo_1 = __importDefault(require("./fifo"));
// Expiry itself lives in Memory and works with every policy.
// When space is needed before anything expires, this one evicts in FIFO order.
class TTL extends fifo_1.default {
    constructor() {
        super('TTL');
    }
}
exports.default = TTL;
