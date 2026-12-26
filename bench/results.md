# Benchmark results, 26 December 2026

Code: encache 2.0.0. 2.0.1 has the same cache code.
Machine: AMD Ryzen 5 3600XT, Node v22.24.0, inside a Linux virtual machine on the PC.
Each number is the median of 5 fresh processes, with the lowest and highest in brackets.

Run it yourself from the encache folder: `npx tsc`, then `node bench/bench.js`.

## Reads: 100,000 keys, Zipf traffic (a few keys are very popular)

| Policy | Mean ns | Median ns | p99 ns | Million reads/s |
|---|---:|---:|---:|---:|
| LRU | 200 (166-202) | 190 (180-200) | 1060 (840-1250) | 5.0 (4.9-6.0) |
| FIFO | 119 (109-169) | 150 (140-160) | 950 (710-1040) | 8.4 (5.9-9.1) |
| NO_EVICTION | 102 (99-164) | 140 (140-160) | 840 (770-1240) | 9.8 (6.1-10.1) |
| RANDOM | 117 (93-218) | 150 (130-210) | 890 (740-1380) | 8.5 (4.6-10.7) |
| TTL | 205 (170-259) | 220 (200-240) | 940 (890-1310) | 4.9 (3.9-5.9) |
| LFU | 536 (434-576) | 450 (420-600) | 1560 (1400-2370) | 1.9 (1.7-2.3) |

Median and p99 time every call on its own, so they include the timer (about 40 ns).
The mean comes from one long loop and does not.

## Reads against other versions: same traffic, FIFO

| Library | Mean ns, first session | Mean ns, repeat |
|---|---:|---:|
| encache, refactored | 146 (132-181) | 177 (94-208) |
| encache 1.1.1 (npm) | 1996 (1988-2181) | 2028 (1970-2077) |
| node-cache 5.1.2, cloning off | 87 (85-109) | 105 (81-175) |
| plain Map | 44 (41-56) | 45 (42-49) |

The refactor is 11x to 14x faster than 1.1.1, which was async and awaited every call.

## Object size: 50 keys, LRU

| Value | JSON size | Put | Get ns |
|---|---:|---:|---:|
| nested object | 0.15 KB | 2.0 us | 28 |
| nested object | 1 KB | 9.5 us | 28 |
| nested object | 10 KB | 87 us | 28 |
| nested object | 105 KB | 0.92 ms | 28 |
| nested object | 1 MB | 9.4 ms | 29 |
| string | 1 MB | 0.52 us | 25 |
| Buffer | 1 MB | 0.54 us | 28 |

A get returns a reference, so size does not matter. A put has to walk the whole object
to measure it, so it grows with size: a 1 MB nested object blocks Node for about 9 ms.
These gets are faster than the table above because 50 keys fit in the CPU cache.

## Eviction: a full cache, where every put also evicts one entry (us per put)

| Policy | 1,000 entries | 10,000 | 100,000 |
|---|---:|---:|---:|
| LRU | 0.98 | 1.00 | 1.26 |
| FIFO | 0.99 | 1.01 | 1.15 |
| LFU | 1.19 | 1.28 | 1.68 |
| RANDOM | 1.27 | 1.47 | 2.11 |

## Server simulation

20,000 records (90% about 1 KB, 9% about 13 KB, 1% about 130 KB), Zipf traffic, room for
10% of the total bytes. A miss stores the record; loading it from a database is not timed.

| Policy | Hit rate | us per request |
|---|---:|---:|
| LFU | 75.1% | 9.2 |
| LRU | 68.4% | 10.7 |
| FIFO | 64.1% | 12.6 |
| RANDOM | 64.1% | 12.5 |

Counted memory never went over the limit. The hit rates came out the same on a second machine.
