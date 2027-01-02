const Cache = require('../index');

// A loader that finishes only when the test says so.
const slowLoader = () => {
    const calls = [];
    const load = jest.fn(() => new Promise((resolve, reject) => calls.push({ resolve, reject })));
    return { load, calls };
};
const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('lazyGet: loading', () => {
    test('a miss calls the loader with the key, returns the value and stores it', async () => {
        const cache = new Cache();
        const load = jest.fn(async (key) => key + '!');
        await expect(cache.lazyGet('a', load)).resolves.toBe('a!');
        expect(load).toHaveBeenCalledTimes(1);
        expect(load).toHaveBeenCalledWith('a');
        expect(cache.get('a')).toBe('a!');
    });

    test('the loader can be a normal function', async () => {
        const cache = new Cache();
        await expect(cache.lazyGet('a', () => 5)).resolves.toBe(5);
        expect(cache.get('a')).toBe(5);
    });

    test('a hit returns the stored value and does not call the loader', async () => {
        const cache = new Cache();
        const load = jest.fn();
        cache.put('a', { x: 1 });
        await expect(cache.lazyGet('a', load)).resolves.toEqual({ x: 1 });
        expect(load).not.toHaveBeenCalled();
    });

    test.each([0, '', false, null])('a stored %p is a hit, not a miss', async (value) => {
        const cache = new Cache();
        const load = jest.fn(() => value);
        await cache.lazyGet('a', load);
        await cache.lazyGet('a', load);
        expect(load).toHaveBeenCalledTimes(1);
    });

    test('an expired key is loaded again', async () => {
        const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
        try {
            const cache = new Cache({ expiry: 500 });
            const load = jest.fn(() => 1);
            await cache.lazyGet('a', load);
            now.mockReturnValue(1499);
            await cache.lazyGet('a', load);
            expect(load).toHaveBeenCalledTimes(1);
            now.mockReturnValue(1500);
            await cache.lazyGet('a', load);
            expect(load).toHaveBeenCalledTimes(2);
        } finally {
            now.mockRestore();
        }
    });

    test('a value too big for the cache is returned but not stored', async () => {
        const cache = new Cache({ size: 8 });
        cache.logger.log = jest.fn(); // the refused put logs an error
        const big = 'x'.repeat(100);
        await expect(cache.lazyGet('a', () => big)).resolves.toBe(big);
        expect(cache.keys()).toEqual([]);
    });
});

describe('lazyGet: which loader is used', () => {
    test('the loader given to the constructor is the default', async () => {
        const cache = new Cache({ loader: (key) => key + '!' });
        await expect(cache.lazyGet('a')).resolves.toBe('a!');
    });

    test('a loader given in the call wins over the default', async () => {
        const loader = jest.fn(() => 'default');
        const cache = new Cache({ loader });
        await expect(cache.lazyGet('a', () => 'call')).resolves.toBe('call');
        expect(loader).not.toHaveBeenCalled();
    });

    test('a miss with no loader is rejected', async () => {
        await expect(new Cache().lazyGet('a')).rejects.toThrow('No loader set');
    });
});

describe('lazyGet: many calls at once', () => {
    test('calls for the same key share one load', async () => {
        const cache = new Cache();
        const { load, calls } = slowLoader();
        const all = Promise.all([1, 2, 3].map(() => cache.lazyGet('a', load)));
        await tick();
        expect(load).toHaveBeenCalledTimes(1);
        calls[0].resolve('v');
        await expect(all).resolves.toEqual(['v', 'v', 'v']);
    });

    test('different keys load separately', async () => {
        const cache = new Cache();
        const load = jest.fn(async (key) => key);
        const all = Promise.all([cache.lazyGet('a', load), cache.lazyGet('b', load)]);
        await expect(all).resolves.toEqual(['a', 'b']);
        expect(load).toHaveBeenCalledTimes(2);
    });
});

describe('lazyGet: a failed load', () => {
    test('every waiting call gets the error, nothing is stored, and the next call tries again', async () => {
        const cache = new Cache();
        const load = jest.fn()
            .mockRejectedValueOnce(new Error('db down'))
            .mockResolvedValueOnce('ok');
        const results = await Promise.allSettled([cache.lazyGet('a', load), cache.lazyGet('a', load)]);
        expect(results.map((r) => r.reason && r.reason.message)).toEqual(['db down', 'db down']);
        expect(load).toHaveBeenCalledTimes(1);
        expect(cache.keys()).toEqual([]);
        await expect(cache.lazyGet('a', load)).resolves.toBe('ok');
    });

    test('a loader that throws directly is a rejection too', async () => {
        const load = () => { throw new Error('boom'); };
        await expect(new Cache().lazyGet('a', load)).rejects.toThrow('boom');
    });
});

// The key changes while its load is still running. The old load must not undo that.
describe('lazyGet: the key changes during a load', () => {
    let cache, loader, waiting;
    beforeEach(async () => {
        cache = new Cache();
        loader = slowLoader();
        waiting = cache.lazyGet('a', loader.load);
        await tick();
    });

    test('put: the newer value stays', async () => {
        cache.put('a', 'new');
        loader.calls[0].resolve('old');
        await expect(waiting).resolves.toBe('old'); // the caller still gets what it loaded
        expect(cache.get('a')).toBe('new');
    });

    test('delete: the key does not come back', async () => {
        cache.delete('a');
        loader.calls[0].resolve('old');
        await waiting;
        expect(cache.keys()).toEqual([]);
    });

    test('reset: the key does not come back', async () => {
        cache.reset();
        loader.calls[0].resolve('old');
        await waiting;
        expect(cache.keys()).toEqual([]);
    });

    test('delete, then a new lazyGet: it loads again and the newer load is kept', async () => {
        cache.delete('a');
        const second = cache.lazyGet('a', loader.load);
        await tick();
        expect(loader.load).toHaveBeenCalledTimes(2);
        loader.calls[1].resolve('new');
        await expect(second).resolves.toBe('new');
        loader.calls[0].resolve('old');
        await waiting;
        expect(cache.get('a')).toBe('new');
    });
});

describe('lazyGet: metrics', () => {
    test('a miss and a hit count the same as get, put, get', async () => {
        const byHand = new Cache();
        byHand.get('a');
        byHand.put('a', 1);
        byHand.get('a');

        const lazy = new Cache();
        await lazy.lazyGet('a', () => 1);
        await lazy.lazyGet('a', () => 1);
        expect(lazy.hitRatio()).toBe(byHand.hitRatio());
    });
});
