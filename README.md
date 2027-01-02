![image](https://github.com/user-attachments/assets/608f2841-7a0f-400e-8370-d7c8dc24e37c)

[![npm version](https://badge.fury.io/js/encache.svg)](https://badge.fury.io/js/encache)
![NPM License](https://img.shields.io/npm/l/encache)
![NPM Downloads](https://img.shields.io/npm/dy/encache)
![GitHub commit activity (branch)](https://img.shields.io/github/commit-activity/m/ryuusama09/encache/main)

# encache

An in-memory cache for Node.js with a memory limit, 6 eviction policies, async loading and built-in hit-rate metrics.
**Find out which eviction policy suits your traffic**, and switch to it without restarting.

```bash
npm install encache
```

```js
const Cache = require('encache')   // or: import Cache from 'encache'

const store = new Cache({ size: 50_000_000, policy: 'LRU', expiry: 60_000 })
store.put('user:1', { name: 'Asha' })
store.get('user:1')                // { name: 'Asha' }
store.get('user:2')                // null

// on a miss, load the value and store it
await store.lazyGet('user:2', (key) => db.find(key))
```

> **Set `size` to suit your app.** It is the memory limit in bytes, and the default is 5,000,000 (5 MB).
> When the cache is full, it starts evicting.

encache lives inside one Node.js process. It does not share data between processes or servers, and the
data is gone after a restart. If you need either, use Redis or Memcached.

## How it compares

| | encache | [node-cache](https://www.npmjs.com/package/node-cache) 5.1 | [lru-cache](https://www.npmjs.com/package/lru-cache) 11 |
|---|---|---|---|
| Limit | bytes, estimated for you | number of keys | number of entries, or a size you calculate |
| When full | evicts, using the policy you chose | throws an error | evicts the least recently used |
| Eviction policies | 6, can change while running | none | LRU |
| Time to live | one for the whole cache | per key | per key |
| Loads missing values for you | yes (`lazyGet`) | no | yes (`fetchMethod`) |
| Hit rate | `hitRatio()` | hit and miss counts in `getStats()` | build your own from its metrics events |
| `get` returns | the stored object | a copy by default | the stored object |
| Typed values in TypeScript | no, `get` returns `any` | yes | yes |
| Dependencies | `log4js`, `object-sizeof` | `clone` | none |

Choose **encache** to compare policies on your own traffic, or to cap memory without writing a size function.
Choose **lru-cache** if you know you want LRU, or need a time to live per key.

## Benchmarks

Ryzen 5 3600XT, Node 22, in a Linux VM. The
[full results](https://github.com/ryuusama09/encache/blob/main/bench/results.md) and the
[script](https://github.com/ryuusama09/encache/blob/main/bench/bench.js) are in the repository.

**Hit rate**, with room for 10% of the data and a few keys much more popular than the rest:

| LFU | LRU | FIFO | RANDOM |
|---:|---:|---:|---:|
| 75.1% | 68.4% | 64.1% | 64.1% |

Your traffic will give different numbers.

**Reads**, 100,000 keys, average time per `get` (two sessions):

| Library | ns |
|---|---:|
| plain `Map` | 44 to 45 |
| node-cache, cloning off | 87 to 105 |
| encache 2, FIFO | 146 to 177 |
| encache 1.1.1 | 1996 to 2028 |

**Where encache is slow**

- node-cache with cloning off reads faster, as the table shows.
- `put` measures the whole value, so large nested objects are expensive. A 1 MB nested object takes about
  9 ms and blocks Node while it runs. A 1 MB string or Buffer takes under 1 µs.
- LFU gives the best hit rate here but has the slowest reads: 536 ns on average, against 200 ns for LRU.

lru-cache has not been benchmarked against encache yet.

## Creating a cache

```js
const store = new Cache({
  size: 50_000_000,  // memory limit in bytes, default 5_000_000
  policy: 'LRU',     // default 'FIFO'
  expiry: 60_000,    // time to live in milliseconds, leave it out to never expire
  loader: (key) => db.find(key)  // optional, used by lazyGet on a miss
})
```

The size of a value is an estimate from [`object-sizeof`](https://www.npmjs.com/package/object-sizeof).
Keys and the cache's own bookkeeping are not counted, so real memory use is higher than the limit.

## Loading missing values

`lazyGet` returns the stored value. On a miss it calls your loader, stores the result and returns it:

```js
const store = new Cache({ size: 50_000_000, loader: (key) => db.find(key) })

await store.lazyGet('user:1')                            // uses the loader above
await store.lazyGet('user:1', (key) => api.fetch(key))   // uses this loader for this call
```

- The loader gets the key, and can be a normal or an async function.
- If many calls miss the same key at once, the loader runs once and they all share its result.
- If the loader fails, every waiting call gets the error. Nothing is stored, and the next call tries again.
- If you `put`, `delete` or `reset` the key while it is loading, the loaded value is returned but not stored,
  so it cannot replace newer data.
- Whatever the loader returns is stored, including `null`.
- On a miss with no loader, it rejects with `No loader set`.

`lazyGet` always returns a promise. `get` and `put` are not async.

## Eviction policies

| Policy | What goes first when the cache is full |
|---|---|
| `FIFO` | the oldest key (default) |
| `LRU` | the key that was not used for the longest time |
| `LFU` | the least often used key |
| `RANDOM` | any key |
| `TTL` | the oldest key. Also sets a time to live of one hour if you have not set one |
| `NO_EVICTION` | nothing, so `put` returns `false` when the cache is full |

You can switch at any time, and the stored data stays:

```js
store.setPolicy('LFU')
```

An unknown name logs an error and keeps the current policy.

### Finding the best policy for your traffic

Replay the same list of keys, for example from your access logs, against each policy:

```js
for (const policy of ['FIFO', 'LRU', 'LFU', 'RANDOM']) {
  const store = new Cache({ size: 50_000_000, policy })
  let hits = 0
  for (const key of keys) {
    if (store.get(key) !== null) hits++
    else store.put(key, load(key))
  }
  console.log(policy, (100 * hits / keys.length).toFixed(1) + '%')
}
```

## Time to live

```js
store.setTTL(1000)   // milliseconds
```

One time to live is shared by every key and works with every policy. It counts from the last time a key was
written, and reading does not extend it. There is no background timer: an expired key is never returned, but
its memory is only freed when the key is next used or evicted.

## Methods

| Method | Returns |
|---|---|
| `put(key, value)` | `true`, or `false` if the value could not fit |
| `get(key)` | the value, or `null` on a miss |
| `lazyGet(key, loader?)` | a promise of the value. See [Loading missing values](#loading-missing-values) |
| `delete(key)` | `true` if the key was there |
| `keys()` | a list of the keys that have not expired |
| `reset()` | nothing. Removes every key and resets the metrics, but keeps the policy and time to live |
| `setPolicy(name)` | nothing |
| `setTTL(ms)` | nothing |

`get` and `lazyGet` return the stored object itself, not a copy. If you change it, you change what is in the cache.

If you store `null`, `get` cannot tell you whether the key was there.

## Metrics

| Method | Meaning |
|---|---|
| `hitRatio()` | hits / (calls to `get`, `lazyGet` and `put`) |
| `missRatio()` | 1 - `hitRatio()` |
| `evictionRate()` | evicted and expired keys / (calls to `get`, `lazyGet` and `put`) |
| `fillRate()` | memory used / memory limit |
| `memoryConsumption()` | estimated bytes stored, as a number |
| `show()` | prints all of them to the console |

The ratios are strings with three decimals, such as `'0.750'`, and `'NaN'` before the first call.

**`put` counts too**, so `hitRatio()` is lower than the share of reads that hit. If 3 of 4 reads hit and the
miss is then stored, it shows `'0.600'`, not `'0.750'`. The store that `lazyGet` does after a miss counts as a
`put` as well. It is still fine for comparing policies on the same
traffic. For the exact rate, count hits yourself as in the example above.

## Logging

Errors, such as a value that does not fit, are printed to the console. To also write them to `logs/app.log`:

```js
store.logger.configureFLL('info')   // all, debug, info, warn, error or off
```

encache uses `log4js` and configures it when a cache is created. If your app uses `log4js` too, configure
yours after creating the cache.

## Moving from node-cache

| node-cache | encache |
|---|---|
| `new NodeCache({ stdTTL: 60 })`, in seconds | `new Cache({ size: 50_000_000, expiry: 60_000 })`, in milliseconds |
| `maxKeys: 1000`, throws when full | `size` in bytes, evicts when full |
| `set(key, value)` | `put(key, value)` |
| `set(key, value, ttl)` | no equivalent, the time to live is shared |
| `get(key)` gives `undefined` on a miss | `get(key)` gives `null` |
| `get(key)` gives a copy | `get(key)` gives the stored object |
| `del(key)` | `delete(key)` |
| `flushAll()` | `reset()` |

## Upgrading from encache 2.x

- **`get` returns `null` on a miss**, not the string `'key not found'`. Update any code that checks for that string.
- The default `size` is 5,000,000 bytes, up from 5000. If you never set `size`, the cache can now use more memory.
- New: `lazyGet` and the `loader` option.

## Upgrading from encache 1.x

These changes came in 2.0. Read the section above as well.


- `put` and `get` are no longer async. `await` on them still works, but `.then()` does not.
- Compression is gone, so remove `setCompression()` and the `compression` option.
- `put` now returns `true` or `false`.

## Changes in 2.0.1

- The install is about 1.5 MB instead of 43 MB, because `ts-node` is no longer installed with it.
- Creating a cache no longer creates `logs/app.log`, which crashed on read-only disks. The file is made when
  you turn on file logging.
- The license in `package.json` now says MIT, the same as the `LICENSE` file.

## Development

```bash
npm install
npm test
npm run build
```

## License

[MIT](https://github.com/ryuusama09/encache/blob/main/LICENSE)
