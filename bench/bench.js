// Benchmarks for encache. Build first, then run:
//
//   npx tsc
//   node bench/bench.js            full run, 5 to 10 minutes
//   node bench/bench.js get        one scenario only
//   node bench/bench.js evict LRU  one policy only
//
// Every scenario runs in its own fresh process, RUNS times, so one scenario cannot
// change how V8 optimises the next. The tables show the median run, and the lowest
// and highest run in brackets.

const { execFileSync } = require('child_process');
const os = require('os');
const Cache = require('../dist/index.js');

const RUNS = Number(process.env.RUNS) || 5;
const KEYS = 100_000;
const HUGE = 2 ** 40; // a limit that is never reached

// ---------- helpers ----------

// Seeded, so every run and every policy sees exactly the same traffic.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// Zipf traffic: a few keys are very popular and most are rare, like real requests.
// Returns `count` key numbers, already drawn, so drawing them is never timed.
function zipf(keys, count, skew, seed) {
  const next = random(seed);
  const cumulative = new Float64Array(keys);
  let total = 0;
  for (let i = 0; i < keys; i++) {
    total += 1 / (i + 1) ** skew;
    cumulative[i] = total;
  }
  // Shuffle, so popular keys are not also neighbours in memory.
  const names = Uint32Array.from({ length: keys }, (_, i) => i);
  for (let i = keys - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return Uint32Array.from({ length: count }, () => {
    const target = next() * total;
    let low = 0;
    let high = keys - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (cumulative[mid] < target) low = mid + 1;
      else high = mid;
    }
    return names[low];
  });
}

const keyNames = (count) => Array.from({ length: count }, (_, i) => `user:${i}`);

// A nested API-style response. JSON.stringify(record(n)).length is about 130 bytes per row.
function record(rows, id = 0) {
  return {
    id,
    status: 'ok',
    rows: Array.from({ length: rows }, (_, i) => ({
      sku: `SKU-${id}-${i}`,
      name: `Product number ${i}`,
      price: i * 1.25,
      inStock: i % 3 !== 0,
      tags: ['new', 'sale'],
      seller: { id: i, city: 'Mumbai' },
    })),
  };
}

// Average time per call. Timing a long loop once keeps the timer's own cost out.
function average(count, fn) {
  const start = process.hrtime.bigint();
  for (let i = 0; i < count; i++) fn(i);
  return Number(process.hrtime.bigint() - start) / count;
}

// Median and tail need one timing per call. The timer costs about as much as a get,
// so these are upper bounds: `timer` in the results shows how much of it is the timer.
function percentiles(count, fn) {
  const times = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const start = process.hrtime.bigint();
    fn(i);
    times[i] = Number(process.hrtime.bigint() - start);
  }
  times.sort();
  const at = (p) => times[Math.floor(p * (count - 1))];
  return { p50: at(0.5), p99: at(0.99), p999: at(0.999) };
}

let sink = 0; // results go here, so V8 cannot skip work whose result is unused
const use = (value) => { if (value !== undefined) sink++; };

// ---------- scenarios: each returns { row name: { column: number } } ----------

const scenarios = {
  // Reading 100,000 warm keys under Zipf traffic.
  get(policy) {
    const cache = new Cache({ size: HUGE, policy });
    const names = keyNames(KEYS);
    names.forEach((name, i) => cache.put(name, { id: i, name: `User ${i}` }));
    const order = zipf(KEYS, 2_000_000, 0.99, 1);
    const read = (i) => use(cache.get(names[order[i]]));
    average(order.length, read); // warm up
    const mean = average(order.length, read);
    const timer = percentiles(1_000_000, () => {});
    const { p50, p99, p999 } = percentiles(1_000_000, read);
    return { mean, 'M ops/s': 1000 / mean, p50, p99, p999, 'timer p50': timer.p50, 'timer p99': timer.p99 };
  },

  // The same value size for every key: does size change the cost of a get or a put?
  size(kind) {
    const [type, amount] = kind.split(' ');
    const make = {
      object: (id) => record(Number(amount), id),
      string: (id) => String(id).padEnd(Number(amount), 'x'),
      buffer: () => Buffer.alloc(Number(amount), 1),
    }[type];
    const slots = 50;
    const names = keyNames(slots);
    const values = names.map((_, i) => make(i));
    const cache = new Cache({ size: HUGE, policy: 'LRU' });
    const json = type === 'object' ? JSON.stringify(values[0]).length : Number(amount);
    const puts = Math.max(200, Math.min(200_000, Math.round(3e8 / (json * 30 + 500))));
    const write = (i) => use(cache.put(names[i % slots], values[i % slots]));
    const read = (i) => use(cache.get(names[i % slots]));
    average(puts, write);
    average(1_000_000, read);
    return { 'size KB': json / 1024, 'put us': average(puts, write) / 1000, 'get ns': average(5_000_000, read) };
  },

  // Every put is a new key into a full cache, so every put also evicts.
  evict(kind) {
    const [policy, entries] = kind.split(' ');
    const count = Number(entries);
    const value = { id: 1, name: 'User 1' };
    const probe = new Cache({ size: HUGE });
    probe.put('a', value);
    const cache = new Cache({ size: probe.memoryConsumption() * count, policy });
    const writes = 1_000_000;
    const names = Array.from({ length: count + 2 * writes }, (_, i) => `user:${i}`);
    let next = 0;
    const write = () => use(cache.put(names[next++], value));
    for (let i = 0; i < count; i++) write();
    average(writes, write);
    const before = cache.monitor.evictions;
    const mean = average(writes, write);
    if (cache.monitor.evictions - before !== writes) throw new Error('expected one eviction per put');
    return { 'put + evict ns': mean };
  },

  // A server cache in front of a database: read, and on a miss store the loaded value.
  // 20,000 records of mixed size (90% about 1 KB, 9% about 13 KB, 1% about 130 KB),
  // with room for about 10% of the total bytes.
  traffic(policy) {
    const records = 20_000;
    const names = keyNames(records);
    const next = random(7);
    const values = names.map((_, i) => {
      const roll = next();
      return record(roll < 0.9 ? 8 : roll < 0.99 ? 100 : 1000, i);
    });
    const probe = new Cache({ size: HUGE });
    values.forEach((value, i) => probe.put(names[i], value));
    const limit = Math.floor(probe.memoryConsumption() * 0.1);
    probe.reset();

    const cache = new Cache({ size: limit, policy });
    const order = zipf(records, 600_000, 0.99, 3);
    const warm = 200_000;
    let hits = 0;
    let peak = 0;
    const request = (i) => {
      const name = names[order[i]];
      if (cache.get(name) !== null) hits++;
      else use(cache.put(name, values[order[i]]));
      peak = Math.max(peak, cache.memoryConsumption());
    };
    for (let i = 0; i < warm; i++) request(i);
    hits = 0;
    const mean = average(order.length - warm, (i) => request(i + warm));
    if (peak > limit) throw new Error('went over the memory limit');
    return { 'hit %': (100 * hits) / (order.length - warm), 'us per request': mean / 1000, 'limit MB': limit / 2 ** 20, 'peak MB': peak / 2 ** 20 };
  },
};

// lazyGet with the value already stored, and with a loader that answers at once, so the
// miss is only the library's own cost. `get` is the same read without a promise.
scenarios.lazy = async (kind) => {
  const count = 200_000;
  const names = keyNames(count);
  const cache = new Cache({ size: HUGE, policy: 'LRU' });
  const value = { id: 1, name: 'User 1' };
  let loads = 0;
  const load = () => { loads++; return value; };
  const timed = async () => {
    if (kind === 'get') return average(count, (i) => use(cache.get(names[i])));
    const start = process.hrtime.bigint();
    for (let i = 0; i < count; i++) use(await cache.lazyGet(names[i], load));
    return Number(process.hrtime.bigint() - start) / count;
  };
  const prepare = () => {
    if (kind === 'lazyGet miss') cache.reset();
    else names.forEach((name) => cache.put(name, value));
  };
  for (let i = 0; i < 3; i++) { prepare(); await timed(); } // warm up
  prepare();
  loads = 0;
  const mean = await timed();
  if (loads !== (kind === 'lazyGet miss' ? count : 0)) throw new Error('wrong number of loads');
  return { 'ns per call': mean };
};

// The same small reads on this version, the version on npm, node-cache and
// a plain Map (the floor: no limit, no eviction, no metrics). 1.1.1 is async, so each of
// its calls is awaited. To include it: npm install --no-save encache-old@npm:encache@1.1.1
scenarios.compare = async (library) => {
  const names = keyNames(KEYS);
  const order = zipf(KEYS, 2_000_000, 0.99, 1);
  const value = (i) => ({ id: i, name: `User ${i}` });
  const cache = {
    encache: () => new Cache({ size: HUGE, policy: 'FIFO' }),
    'encache 1.1.1': () => new (require('encache-old'))({ size: HUGE, policy: 'FIFO' }),
    'node-cache': () => new (require('node-cache'))({ useClones: false, checkperiod: 0 }),
    Map: () => new Map(),
  }[library]();
  const timed = async (count, fn) => {
    if (library !== 'encache 1.1.1') return average(count, (i) => use(fn(i)));
    const start = process.hrtime.bigint();
    for (let i = 0; i < count; i++) use(await fn(i));
    return Number(process.hrtime.bigint() - start) / count;
  };
  const values = names.map((_, i) => value(i));
  const read = (i) => cache.get(names[order[i]]);
  for (let i = 0; i < KEYS; i++) await (cache.put ? cache.put(names[i], values[i]) : cache.set(names[i], values[i]));
  await timed(order.length, read);
  const got = await cache.get(names[5]);
  if (got !== values[5]) throw new Error('read back the wrong value');
  return { 'get ns': await timed(order.length, read) };
};

const installed = (name) => { try { require.resolve(name); return true; } catch { return false; } };

const variants = {
  get: ['FIFO', 'LRU', 'LFU', 'TTL', 'RANDOM', 'NO_EVICTION'],
  size: ['object 1', 'object 8', 'object 80', 'object 800', 'object 8000', 'string 1000000', 'buffer 1000000'],
  evict: ['FIFO', 'LRU', 'LFU', 'RANDOM'].flatMap((p) => [1_000, 10_000, 100_000].map((n) => `${p} ${n}`)),
  traffic: ['FIFO', 'LRU', 'LFU', 'RANDOM'],
  lazy: ['get', 'lazyGet hit', 'lazyGet miss'],
  compare: ['encache', 'encache 1.1.1', 'node-cache', 'Map'].filter((name) =>
    name === 'encache 1.1.1' ? installed('encache-old') : name !== 'node-cache' || installed('node-cache')),
};

// ---------- runner ----------

const round = (n) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));

function summary(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)];
  const [low, high] = [sorted[0], sorted[sorted.length - 1]].map(round);
  return low === high ? round(middle) : `${round(middle)} (${low}-${high})`;
}

async function child(name, variant) {
  const result = await scenarios[name](variant);
  if (sink === 0) throw new Error('nothing was measured');
  console.log(JSON.stringify(result));
}

function main() {
  console.log(`${os.cpus()[0].model.trim()}, ${os.type()} ${os.release()}, Node ${process.version}, ${RUNS} runs each\n`);
  for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(scenarios)) {
    console.log(`## ${name}\n`);
    const wanted = variants[name].filter((variant) => variant.startsWith(process.argv[3] || ''));
    wanted.forEach((variant, row) => {
      const runs = Array.from({ length: RUNS }, () =>
        JSON.parse(execFileSync(process.execPath, ['--max-old-space-size=2048', __filename, '--child', name, variant], { encoding: 'utf8' })));
      const columns = Object.keys(runs[0]);
      if (row === 0) {
        console.log(`| | ${columns.join(' | ')} |`);
        console.log(`|---|${columns.map(() => '---:|').join('')}`);
      }
      console.log(`| ${variant} | ${columns.map((c) => summary(runs.map((r) => r[c]))).join(' | ')} |`);
    });
    console.log();
  }
}

if (process.argv[2] === '--child') child(process.argv[3], process.argv[4]);
else main();
