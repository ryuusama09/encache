import Memory from './memory/module';
import monitor from './metrics/metric';
import Logger from './logger/logger';
interface CacheOptions {
    size?: number;
    policy?: string;
    expiry?: number;
}
declare class Cache {
    size: number;
    memory: Memory;
    monitor: monitor;
    private policy;
    logger: Logger;
    constructor(options?: CacheOptions);
    safe(data: any): boolean;
    reset(): void;
    keys(): string[];
    setPolicy(policy: any): void;
    setTTL(ttl: number): void;
    put(key: string, data: any): boolean;
    get(key: string): any;
    delete(key: string): boolean;
    hitRatio(): any;
    missRatio(): any;
    memoryConsumption(): any;
    fillRate(): any;
    evictionRate(): any;
    show(): void;
}
export = Cache;
