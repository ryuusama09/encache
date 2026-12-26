"use strict";
// This file is the entry point for the cache module.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
// const policyFactory = require('./policy/policy')
// const memory = require('./memory/module')
// const monitor = require('./metrics/metric')
// const { compressorFactory, Compressor } = require('./encoding/encoder')
// const Logger = require('./logger/logger')
// const FIFO = require('./policy/fifo')
// const sizeof = require('object-sizeof')
// class cache {
//     constructor(size = 5000) {
//         this.size = size
//         this.memory = new memory(size)
//         this.compressor = new Compressor()
//         this.monitor = new monitor(this.memory)
//         this.policy = new FIFO(this.memory, this.monitor)
//         this.logger = new Logger({},this.monitor)
//     }
//     safe(data){
//         return sizeof(data) <= this.memory.maxmemory
//     }
//     reset(){
//         delete this.memory
//         this.memory = new memory(this.size)
//         delete this.monitor
//         this.monitor = new monitor(this.memory)
//         const type = this.policy.type()
//         delete this.policy
//         this.policy = policyFactory.create(type , this.memory , this.monitor , this.logger)
//     }
//     keys(){
//         return this.policy.keys()
//     }
//     setCompression(method) {
//         try {
//             this.compressor = compressorFactory.create(method)
//         } catch (e) {
//            console.error(e)
//         }
//     }
//     setPolicy(policy) {
//         try{
//             this.policy = policyFactory.create(policy, this.memory, this.monitor , this.logger)
//         } catch(err){
//            this.logger.log(err , "error")
//         }   
//     }
//     setTTL(ttl) {
//         try {
//             if (this.policy.type() !== 'TTL') { throw new Error('policy not set to TTL') }
//             this.policy.setTTL(ttl)
//         } catch (err) {
//             this.logger.log(err , "error")
//         }
//     }
//     async put(key, data) {
//         try{
//         this.monitor.reference()
//         if(!this.safe(data)){throw new Error("Data size exceeds cache size")}
//         data = await this.compressor.compress(data)
//         await this.policy.put(key, data)
//         }catch(err){
//             this.logger.log(err, "error")
//         }
//     }
//     async get(key) {
//         this.monitor.reference()
//         let data = await this.policy.get(key)
//         return await this.compressor.decompress(data)
//     }
//     hitRatio() {
//         return this.monitor.hitRatio()
//     }
//     missRatio() {
//         return this.monitor.missRatio()
//     }
//     memoryConsumption() {
//         return this.monitor.memoryConsumption()
//     }
//     fillRate() {
//         return this.monitor.fillRate()
//     }
//     evictionRate() {
//         return this.monitor.evictionRate()
//     }
//     show() {
//         this.logger.show()
//     }
// }
// module.exports = cache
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
