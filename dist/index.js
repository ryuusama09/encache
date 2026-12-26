"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const module_1 = __importDefault(require("./memory/module"));
const metric_1 = __importDefault(require("./metrics/metric"));
const logger_1 = __importDefault(require("./logger/logger"));
const index_1 = require("./policy/index");
const DEFAULT_TTL = 3600 * 1000; // one hour, used by the TTL policy when no expiry is given
// Thin front of the library: it only calls Memory, and reports to the monitor and logger.
class Cache {
    size;
    memory;
    monitor;
    policy;
    logger;
    constructor(options = {}) {
        this.size = options.size || 5000;
        this.policy = new index_1.FIFO();
        this.memory = new module_1.default({
            limit: this.size,
            policy: this.policy,
            expiry: options.expiry,
            onEvict: () => this.monitor.evict(),
        });
        this.monitor = new metric_1.default(this.memory);
        this.logger = new logger_1.default({}, this.monitor);
        if (options.policy) {
            this.setPolicy(options.policy);
        }
    }
    safe(data) {
        return this.memory.isSafe(data);
    }
    reset() {
        this.memory.clear();
        this.monitor.reset();
    }
    keys() {
        return this.memory.keys();
    }
    setPolicy(policy) {
        try {
            this.policy = index_1.policyFactory.create(policy);
            this.memory.setPolicy(this.policy);
            if (this.policy.type() === 'TTL' && !this.memory.getTTL()) {
                this.memory.setTTL(DEFAULT_TTL);
            }
        }
        catch (err) {
            this.logger.log(err, "error");
        }
    }
    setTTL(ttl) {
        this.memory.setTTL(ttl);
    }
    put(key, data) {
        this.monitor.reference();
        const stored = this.memory.set(key, data);
        if (!stored) {
            this.logger.log(`Cannot insert ${key}, not enough space in the cache`, "error");
        }
        return stored;
    }
    get(key) {
        this.monitor.reference();
        const entry = this.memory.get(key);
        if (!entry) {
            return 'key not found';
        }
        this.monitor.hit();
        return entry.value;
    }
    delete(key) {
        return this.memory.delete(key);
    }
    hitRatio() {
        return this.monitor.hitRatio();
    }
    missRatio() {
        return this.monitor.missRatio();
    }
    memoryConsumption() {
        return this.monitor.memoryConsumption();
    }
    fillRate() {
        return this.monitor.fillRate();
    }
    evictionRate() {
        return this.monitor.evictionRate();
    }
    show() {
        this.logger.show();
    }
}
module.exports = Cache;
