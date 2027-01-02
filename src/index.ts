
import Memory from './memory/module';
import monitor from './metrics/metric';
import Logger from './logger/logger';
import Policy from './policy/base';
import { FIFO, policyFactory } from './policy/index';

const DEFAULT_TTL = 3600 * 1000; // one hour, used by the TTL policy when no expiry is given

interface CacheOptions {
  size?: number;   // memory limit in bytes
  policy?: string;
  expiry?: number; 
  loader ?: callback
  // ttl in milliseconds for every entry, leave out to never expire
}
type callback = (param : string) => any
// Thin front of the library: it only calls Memory, and reports to the monitor and logger.
class Cache {
 
  public size: number;
  public memory: Memory;
  public monitor: monitor;
  private policy: Policy;
  public logger: Logger;
  private requests : Map<string , Promise<any>>;
  private loader : callback

  constructor(options: CacheOptions = {}) {
    this.size = options.size || 5000_000; //5 MB default ... 
    this.policy = new FIFO();
    this.memory = new Memory({
      limit: this.size,
      policy: this.policy,
      expiry: options.expiry,
      onEvict: () => this.monitor.evict(),
    });
    this.monitor = new monitor(this.memory);
    this.logger = new Logger({}, this.monitor);
    this.requests = new Map<string , Promise<any>>();
    this.loader = options.loader || undefined;
    if (options.policy) {
      this.setPolicy(options.policy);
    }
  }

  safe(data: any): boolean {
    return this.memory.isSafe(data);
  }

  reset(): void {
    this.requests.clear();
    this.memory.clear();
    this.monitor.reset();
  }

  keys(): string[] {
    return this.memory.keys();
  }

  setPolicy(policy: any): void {
    try {
      this.policy = policyFactory.create(policy);
      this.memory.setPolicy(this.policy);
      if (this.policy.type() === 'TTL' && !this.memory.getTTL()) {
        this.memory.setTTL(DEFAULT_TTL);
      }
    } catch (err) {
      this.logger.log(err, "error");
    }
  }

  setTTL(ttl: number): void {
    this.memory.setTTL(ttl);
  }

  put(key: string, data: any): boolean {
    this.requests.delete(key);  
    this.monitor.reference();
    const stored = this.memory.set(key, data);
    if (!stored) {
      this.logger.log(`Cannot insert ${key}, not enough space in the cache`, "error");
    }
    return stored;
  }

  get(key: string): any {
    this.monitor.reference();
    const entry = this.memory.get(key);  
    if(!entry){
      return null;
    } 
    this.monitor.hit();
    return entry.value;
  }
 
  async lazyGet( key: string , load: callback | undefined = this.loader ) : Promise <any> {
    const answer = this.memory.get(key)
    this.monitor.reference()
    if(answer){
      this.monitor.hit()
      return Promise.resolve(answer.value);
    }
    const fetching = this.requests.get(key);
    if(fetching){
      // already in progress 
      return fetching
    }
     if (!load) return Promise.reject(new Error('No loader set'));
    const promise = Promise.resolve()
                    .then(()=>load(key))
                    .then((value) => {
                      // store it only if nobody changed the key meanwhile
                      if (this.requests.get(key) === promise) this.put(key, value);
                      return value;
                    })
                    .finally(() => {
                      // has been resolved now . remove it from my map...
                      if (this.requests.get(key) === promise) this.requests.delete(key);
                    });
    this.requests.set(key , promise)
    return promise;
  }

  delete(key: string): boolean {
    this.requests.delete(key);  
    return this.memory.delete(key);
  }

  hitRatio(): any {
    return this.monitor.hitRatio();
  }

  missRatio(): any {
    return this.monitor.missRatio();
  }

  memoryConsumption(): any {
    return this.monitor.memoryConsumption();
  }

  fillRate(): any {
    return this.monitor.fillRate();
  }

  evictionRate(): any {
    return this.monitor.evictionRate();
  }

  show(): void {
    this.logger.show();
  }
}

export = Cache;
