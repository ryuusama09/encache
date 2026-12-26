"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// A policy only keeps the order of the entries. It never touches the stored data:
// Memory tells it what happened (onAdd, onHit, onDelete) and asks who goes next (victim).
class Policy {
    name;
    constructor(name) {
        this.name = name;
    }
    type() {
        return this.name;
    }
    onAdd(_entry) { }
    onHit(_entry) { }
    onDelete(_entry) { }
}
exports.default = Policy;
