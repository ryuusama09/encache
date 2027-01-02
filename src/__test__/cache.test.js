const Cache = require('../index');
const Memory = require('../memory/module').default;
const policyFactory = require('../policy/policy').default;

const POLICIES = ['FIFO', 'LRU', 'LFU', 'TTL', 'RANDOM', 'NO_EVICTION'];

// numbers are 8 bytes each, so a limit of 24 holds 3 of them
const make = (policy, limit = 24, expiry = 0) =>
    new Memory({ limit, expiry, policy: policyFactory.create(policy) });

describe('Eviction order', () => {
    const fill = (policy) => {
        const memory = make(policy);
        ['a', 'b', 'c'].forEach((key, i) => memory.set(key, i));
        return memory;
    };

    test('FIFO drops the first key, even if it was just read', () => {
        const memory = fill('FIFO');
        memory.get('a');
        memory.set('d', 1);
        expect(memory.keys()).toEqual(['b', 'c', 'd']);
    });

    test('LRU drops the key that was not used for the longest time', () => {
        const memory = fill('LRU');
        memory.get('a');
        memory.set('d', 1);
        expect(memory.keys()).toEqual(['a', 'c', 'd']);
    });

    test('LFU drops the least used key', () => {
        const memory = fill('LFU');
        ['a', 'a', 'b', 'c', 'c'].forEach((key) => memory.get(key));
        memory.set('d', 1);
        expect(memory.keys()).toEqual(['a', 'c', 'd']);
        memory.set('e', 1); // d was used once, a and c three times
        expect(memory.keys()).toEqual(['a', 'c', 'e']);
    });

    test('LFU finds the next group after a delete empties the lowest one', () => {
        const memory = fill('LFU');
        ['a', 'a', 'a', 'b'].forEach((key) => memory.get(key));
        memory.delete('c');
        memory.set('big', 'xxxx'); // 16 bytes: must evict one of a, b
        expect(memory.keys()).toEqual(['a', 'big']);
    });

    test('RANDOM drops exactly one key', () => {
        const memory = fill('RANDOM');
        memory.set('d', 1);
        expect(memory.keys()).toHaveLength(3);
        expect(memory.has('d')).toBe(true);
    });

    test('NO_EVICTION refuses the write and keeps everything', () => {
        const memory = fill('NO_EVICTION');
        expect(memory.set('d', 1)).toBe(false);
        expect(memory.set('a', 'x'.repeat(8))).toBe(false);
        expect(memory.get('a').value).toBe(0);
        expect(memory.keys()).toEqual(['a', 'b', 'c']);
    });

    test('changing the policy keeps the stored keys evictable', () => {
        const memory = fill('FIFO');
        memory.setPolicy(policyFactory.create('LRU'));
        memory.get('a');
        memory.set('d', 1);
        expect(memory.keys()).toEqual(['a', 'c', 'd']);
    });
});

describe('Size', () => {
    test('overwriting replaces the old size', () => {
        const memory = make('FIFO', 100);
        memory.set('a', 'x'.repeat(10));
        memory.set('a', 1);
        expect(memory.getCurrentMemory()).toBe(8);
        memory.delete('a');
        expect(memory.getCurrentMemory()).toBe(0);
    });

    test('a value that can never fit is refused and nothing is lost', () => {
        const memory = make('LRU');
        memory.set('a', 1);
        expect(memory.set('a', 'x'.repeat(100))).toBe(false);
        expect(memory.get('a').value).toBe(1);
    });

    // Compares the size count, limit and order against the real contents after random work.
    test.each(POLICIES)('%s stays consistent under random operations', (name) => {
        let seed = 7;
        const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
        const memory = make(name, 400);
        for (let i = 0; i < 20000; i++) {
            const key = 'k' + random(40);
            const action = random(10);
            if (action < 5) {
                const value = 'x'.repeat(random(60));
                if (memory.set(key, value)) { expect(memory.get(key).value).toBe(value); }
            } else if (action < 9) { memory.get(key); } else { memory.delete(key); }
            const total = [...memory.store.values()].reduce((sum, e) => sum + e.size, 0);
            if (total !== memory.getCurrentMemory() || total > 400) { throw new Error('size drifted at step ' + i); }
        }
        if (name !== 'NO_EVICTION') {
            // the policy must know exactly the stored entries
            while (!memory.empty()) { expect(memory.delete(memory.policy.victim().key)).toBe(true); }
            expect(memory.policy.victim()).toBeNull();
        }
    });
});

describe('TTL', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test.each(POLICIES)('%s: an expired key is gone from memory and from the order', (name) => {
        const memory = make(name, 24, 1000);
        memory.set('a', 1);
        jest.advanceTimersByTime(999);
        expect(memory.get('a').value).toBe(1); // reading does not extend its life
        jest.advanceTimersByTime(1);
        expect(memory.keys()).toEqual([]);
        expect(memory.get('a')).toBeNull();
        expect(memory.getCurrentMemory()).toBe(0);
        expect(memory.policy.victim()).toBeNull();
    });

    test('overwriting restarts the ttl', () => {
        const memory = make('FIFO', 24, 1000);
        memory.set('a', 1);
        jest.advanceTimersByTime(900);
        memory.set('a', 2);
        jest.advanceTimersByTime(900);
        expect(memory.get('a').value).toBe(2);
    });

    test('the TTL policy expires after one hour by default', () => {
        const cache = new Cache({ policy: 'TTL' });
        cache.put('a', 1);
        jest.advanceTimersByTime(3600 * 1000 - 1);
        expect(cache.get('a')).toBe(1);
        jest.advanceTimersByTime(1);
        expect(cache.get('a')).toBeNull();
    });
});

describe('Cache', () => {
    test.each(POLICIES)('%s: put, get, delete and a miss', (policy) => {
        const cache = new Cache({ policy });
        expect(cache.put('a', { x: 1 })).toBe(true);
        expect(cache.get('a')).toEqual({ x: 1 });
        expect(cache.delete('a')).toBe(true);
        expect(cache.get('a')).toBeNull();
    });

    test('the default size is 5 MB', () => {
        expect(new Cache().size).toBe(5_000_000);
        expect(new Cache().memory.maxmemory).toBe(5_000_000);
    });

    test('a miss returns null and is not counted as a hit', () => {
        const cache = new Cache();
        expect(cache.get('a')).toBeNull();
        expect(cache.hitRatio()).toBe('0.000');
    });

    test.each([0, '', false])('a stored %p comes back as it is, not as null', (value) => {
        const cache = new Cache();
        cache.put('a', value);
        expect(cache.get('a')).toBe(value);
    });

    test('metrics follow the memory', () => {
        const cache = new Cache({ size: 16 });
        cache.put('a', 1);
        cache.put('b', 1);
        cache.put('c', 1);
        cache.get('c');
        expect(cache.memoryConsumption()).toBe(16);
        expect(cache.fillRate()).toBe('1.000');
        expect(cache.evictionRate()).toBe('0.250');
        expect(cache.hitRatio()).toBe('0.250');
    });

    test('reset empties the cache and keeps its policy and ttl', () => {
        const cache = new Cache({ policy: 'LRU', expiry: 500 });
        cache.put('a', 1);
        cache.reset();
        expect(cache.keys()).toEqual([]);
        expect(cache.memoryConsumption()).toBe(0);
        cache.put('b', 1);
        expect(cache.get('b')).toBe(1);
        expect(cache.policy.type()).toBe('LRU');
        expect(cache.memory.getTTL()).toBe(500);
    });

    test('an unknown policy keeps the current one', () => {
        const cache = new Cache({ policy: 'nope' });
        cache.put('a', 1);
        expect(cache.get('a')).toBe(1);
    });
});
