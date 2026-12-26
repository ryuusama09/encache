"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const object_sizeof_1 = __importDefault(require("object-sizeof"));
// Owns the data: storing, making space, deleting and expiry all happen here.
// The policy is only told what happened, and asked who should go next.
class Memory {
    store;
    policy;
    currentMemory;
    ttl;
    onEvict;
    maxmemory;
    constructor(options) {
        this.store = new Map();
        this.policy = options.policy;
        this.currentMemory = 0;
        this.maxmemory = options.limit;
        this.ttl = options.expiry || 0;
        this.onEvict = options.onEvict || (() => { });
    }
    getCurrentMemory() {
        return this.currentMemory;
    }
    getTTL() {
        return this.ttl;
    }
    // Applies to the entries already stored too, because they keep their write time.
    setTTL(ttl) {
        this.ttl = ttl;
    }
    // The new policy has not seen the stored entries yet, so hand them over.
    setPolicy(policy) {
        this.policy = policy;
        for (const entry of this.store.values()) {
            policy.onAdd(entry);
        }
    }
    empty() {
        return this.store.size === 0;
    }
    has(key) {
        const entry = this.store.get(key);
        return entry !== undefined && !this.expired(entry);
    }
    keys() {
        return Array.from(this.store.keys()).filter((key) => this.has(key));
    }
    // Could this value ever fit, even in an empty cache?
    isSafe(data) {
        return (0, object_sizeof_1.default)(data) <= this.maxmemory;
    }
    get(key) {
        const entry = this.live(key);
        if (!entry) {
            return null;
        }
        this.policy.onHit(entry);
        return entry;
    }
    // Returns false if there is no way to make the value fit.
    set(key, value) {
        const size = (0, object_sizeof_1.default)(value);
        if (size > this.maxmemory) {
            return false;
        }
        let old = this.live(key);
        if (old) {
            this.policy.onHit(old); // an overwrite counts as a use
        }
        // The old value's bytes are free to reuse, since we are replacing it.
        while (this.currentMemory - (old ? old.size : 0) + size > this.maxmemory) {
            const victim = this.policy.victim();
            if (!victim) {
                return false;
            }
            if (victim === old) {
                this.remove(old);
                old = null;
            }
            else {
                this.evict(victim);
            }
        }
        if (old) {
            this.currentMemory += size - old.size;
            old.value = value;
            old.size = size;
            old.created = Date.now();
            return true;
        }
        const entry = { key, value, size, created: Date.now(), prev: null, next: null };
        this.store.set(key, entry);
        this.currentMemory += size;
        this.policy.onAdd(entry);
        return true;
    }
    delete(key) {
        const entry = this.store.get(key);
        if (!entry) {
            return false;
        }
        this.remove(entry);
        return true;
    }
    clear() {
        for (const entry of this.store.values()) {
            this.remove(entry);
        }
    }
    expired(entry) {
        return this.ttl > 0 && Date.now() - entry.created >= this.ttl;
    }
    // Finds an entry, dropping it first if its time is up.
    live(key) {
        const entry = this.store.get(key);
        if (!entry) {
            return null;
        }
        if (this.expired(entry)) {
            this.evict(entry);
            return null;
        }
        return entry;
    }
    evict(entry) {
        this.remove(entry);
        this.onEvict();
    }
    // The only place an entry leaves, so the size and the policy's order stay right.
    remove(entry) {
        this.store.delete(entry.key);
        this.currentMemory -= entry.size;
        this.policy.onDelete(entry);
    }
}
exports.default = Memory;
