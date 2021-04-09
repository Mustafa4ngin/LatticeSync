/**
 * LatticeSync — CRDT Benchmark Suite
 *
 * Measures throughput (ops/sec) for core CRDT operations:
 * creation, mutation, merge, serialization, and sync.
 *
 * Run: npx ts-node benchmarks/crdt-bench.ts
 */

import { GCounter } from '../src/counters/g-counter';
import { PNCounter } from '../src/counters/pn-counter';
import { BoundedCounter } from '../src/counters/bounded-counter';
import { GSet } from '../src/sets/g-set';
import { ORSet } from '../src/sets/or-set';
import { LWWSet } from '../src/sets/lww-set';
import { TwoPhaseSet } from '../src/sets/two-phase-set';
import { LWWRegister } from '../src/registers/lww-register';
import { MVRegister } from '../src/registers/mv-register';
import { LWWMap } from '../src/maps/lww-map';
import { ORMap } from '../src/maps/or-map';
import { VectorClock } from '../src/clocks/vector-clock';
import { HybridLogicalClock } from '../src/clocks/hlc';
import { LamportClock } from '../src/clocks/lamport';
import { MerkleTree } from '../src/merkle/merkle-tree';
import { MerkleDAG } from '../src/merkle/dag';
import { BloomFilter } from '../src/merkle/bloom-filter';
import { WriteAheadLog } from '../src/storage/wal';
import { DeltaStateManager } from '../src/sync/delta-state';
import { OperationLog } from '../src/sync/operation-log';

interface BenchResult {
  name: string;
  ops: number;
  elapsed: number;
  opsPerSec: number;
}

function bench(name: string, iterations: number, fn: () => void): BenchResult {
  // warmup
  for (let i = 0; i < Math.min(100, iterations); i++) fn();

  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const elapsed = performance.now() - start;

  return {
    name,
    ops: iterations,
    elapsed: Math.round(elapsed * 100) / 100,
    opsPerSec: Math.round(iterations / (elapsed / 1000)),
  };
}

function formatResult(r: BenchResult): string {
  const opsStr = r.opsPerSec.toLocaleString().padStart(12);
  const msStr = `${r.elapsed}ms`.padStart(10);
  return `  ${r.name.padEnd(45)} ${opsStr} ops/s  ${msStr}`;
}

function section(title: string): void {
  console.log(`\n${'═'.repeat(72)}`);
  console.log(`  ${title}`);
  console.log(`${'═'.repeat(72)}`);
}

// ─── Clock Benchmarks ───────────────────────────────────────────────────

function benchClocks(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 100_000;

  let clock = 0;
  const hlc = new HybridLogicalClock('node-0', { physicalClock: () => ++clock });
  results.push(bench('HLC.now()', N, () => hlc.now()));

  clock = 0;
  const hlc2 = new HybridLogicalClock('node-1', { physicalClock: () => ++clock });
  const ts = hlc2.now();
  results.push(bench('HLC.receive()', N, () => {
    hlc.receive({ ...ts, wallClock: ++clock });
  }));

  const lamport = new LamportClock('node-0', 0, 10);
  results.push(bench('LamportClock.tick()', N, () => lamport.tick()));

  const vc1 = new VectorClock('a', new Map([['a', 0], ['b', 0], ['c', 0]]));
  const vc2 = new VectorClock('b', new Map([['a', 5], ['b', 10], ['c', 3]]));
  results.push(bench('VectorClock.compare()', N, () => vc1.compare(vc2)));

  results.push(bench('VectorClock.merge()', N, () => vc1.merge(vc2)));

  return results;
}

// ─── Counter Benchmarks ─────────────────────────────────────────────────

function benchCounters(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 100_000;

  const gc = new GCounter('a');
  results.push(bench('GCounter.increment()', N, () => gc.increment()));
  results.push(bench('GCounter.value()', N, () => gc.value()));

  const gc2 = new GCounter('b');
  for (let i = 0; i < 1000; i++) gc2.increment();
  const gcState = gc2.state();
  results.push(bench('GCounter.merge()', N, () => gc.merge(gcState)));

  const pn = new PNCounter('a');
  results.push(bench('PNCounter.increment()', N, () => pn.increment()));
  results.push(bench('PNCounter.decrement()', N, () => pn.decrement()));

  const bc = new BoundedCounter('a', { upper: Infinity, lower: -Infinity });
  results.push(bench('BoundedCounter.increment()', N, () => bc.increment()));

  return results;
}

// ─── Set Benchmarks ─────────────────────────────────────────────────────

function benchSets(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 50_000;

  const gs = new GSet<string>('a');
  let gi = 0;
  results.push(bench('GSet.add()', N, () => gs.add(`item-${gi++}`)));

  const orSet = new ORSet<string>('a');
  let oi = 0;
  results.push(bench('ORSet.add()', N, () => orSet.add(`item-${oi++}`)));

  results.push(bench('ORSet.has() (hit)', N, () => orSet.has('item-100')));
  results.push(bench('ORSet.has() (miss)', N, () => orSet.has('nonexistent')));

  const orSet2 = new ORSet<string>('b');
  for (let i = 0; i < 500; i++) orSet2.add(`remote-${i}`);
  const orState = orSet2.state();
  results.push(bench('ORSet.merge() (500 entries)', 1000, () => {
    const target = new ORSet<string>('c');
    target.merge(orState);
  }));

  let clock2 = 0;
  const lwwSet = new LWWSet<string>('a', { physicalClock: () => ++clock2 });
  let li = 0;
  results.push(bench('LWWSet.add()', N, () => lwwSet.add(`item-${li++}`)));

  const tps = new TwoPhaseSet<string>('a');
  let ti = 0;
  results.push(bench('TwoPhaseSet.add()', N, () => tps.add(`item-${ti++}`)));

  return results;
}

// ─── Register Benchmarks ────────────────────────────────────────────────

function benchRegisters(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 100_000;

  let clock = 0;
  const lww = new LWWRegister<number>('a', 0, { physicalClock: () => ++clock, maxHistory: 10 });
  results.push(bench('LWWRegister.set()', N, () => lww.set(Math.random())));

  const mv = new MVRegister<number>('a');
  results.push(bench('MVRegister.set()', N, () => mv.set(Math.random())));

  return results;
}

// ─── Map Benchmarks ─────────────────────────────────────────────────────

function benchMaps(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 50_000;

  let clock = 0;
  const lwwMap = new LWWMap<number>('a', { physicalClock: () => ++clock });
  let mi = 0;
  results.push(bench('LWWMap.set()', N, () => lwwMap.set(`key-${mi++}`, mi)));
  results.push(bench('LWWMap.get() (hit)', N, () => lwwMap.get('key-100')));

  const orMap = new ORMap<number>('a');
  let omi = 0;
  results.push(bench('ORMap.set()', N, () => orMap.set(`key-${omi++}`, omi)));
  results.push(bench('ORMap.get() (hit)', N, () => orMap.get('key-100')));

  return results;
}

// ─── Merkle Benchmarks ──────────────────────────────────────────────────

function benchMerkle(): BenchResult[] {
  const results: BenchResult[] = [];

  const data = Array.from({ length: 1000 }, (_, i) => `leaf-${i}`);
  results.push(bench('MerkleTree.build(1000 leaves)', 500, () => {
    new MerkleTree(data);
  }));

  const tree = new MerkleTree(data);
  results.push(bench('MerkleTree.proof()', 10_000, () => tree.proof(500)));
  const proof = tree.proof(500)!;
  results.push(bench('MerkleTree.verify()', 10_000, () => tree.verify(proof)));

  const dag = new MerkleDAG('a');
  results.push(bench('MerkleDAG.append()', 10_000, () => dag.append({ type: 'test' })));

  const bloom = new BloomFilter(4096, 3);
  let bi = 0;
  results.push(bench('BloomFilter.add()', 100_000, () => bloom.add(`item-${bi++}`)));
  results.push(bench('BloomFilter.mayContain()', 100_000, () => bloom.mayContain('item-500')));

  return results;
}

// ─── Storage Benchmarks ─────────────────────────────────────────────────

function benchStorage(): BenchResult[] {
  const results: BenchResult[] = [];

  const wal = new WriteAheadLog('node-0', { maxEntries: 200_000 });
  results.push(bench('WAL.append()', 50_000, () => {
    wal.append('set', 'lww-map', { key: 'k', after: 42 });
  }));

  results.push(bench('WAL.entriesSince() (binary search)', 10_000, () => {
    wal.entriesSince(25_000);
  }));

  results.push(bench('WAL.getEntry() (index lookup)', 50_000, () => {
    wal.getEntry(25_000);
  }));

  return results;
}

// ─── Sync Benchmarks ────────────────────────────────────────────────────

function benchSync(): BenchResult[] {
  const results: BenchResult[] = [];

  const delta = new DeltaStateManager('a', 50_000);
  results.push(bench('DeltaStateManager.recordDelta()', 20_000, () => {
    delta.recordDelta({ type: 'g-counter', entries: { a: 1 } });
  }));

  const opLog = new OperationLog('a', 50_000);
  results.push(bench('OperationLog.append()', 20_000, () => {
    opLog.append('set', 'key', 42);
  }));

  return results;
}

// ─── Serialization Benchmarks ───────────────────────────────────────────

function benchSerialization(): BenchResult[] {
  const results: BenchResult[] = [];
  const N = 10_000;

  const orSet = new ORSet<string>('a');
  for (let i = 0; i < 500; i++) orSet.add(`item-${i}`);
  results.push(bench('ORSet.serialize() (500 items)', N, () => orSet.serialize()));
  results.push(bench('ORSet.state() (500 items)', N, () => orSet.state()));

  const vc = new VectorClock('a', new Map(
    Array.from({ length: 20 }, (_, i) => [`node-${i}`, i * 100])
  ));
  results.push(bench('VectorClock.serialize() (20 nodes)', N, () => vc.serialize()));

  const dag = new MerkleDAG('a');
  for (let i = 0; i < 100; i++) dag.append({ type: `v${i}` });
  results.push(bench('MerkleDAG.serialize() (100 nodes)', 1000, () => dag.serialize()));

  return results;
}

// ─── Main ───────────────────────────────────────────────────────────────

function main(): void {
  console.log('╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║              LatticeSync — CRDT Benchmark Suite                     ║');
  console.log('║              Node.js ' + process.version.padEnd(44) +                '║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝');

  const allResults: BenchResult[] = [];

  section('Clocks');
  for (const r of benchClocks()) { console.log(formatResult(r)); allResults.push(r); }

  section('Counters');
  for (const r of benchCounters()) { console.log(formatResult(r)); allResults.push(r); }

  section('Sets');
  for (const r of benchSets()) { console.log(formatResult(r)); allResults.push(r); }

  section('Registers');
  for (const r of benchRegisters()) { console.log(formatResult(r)); allResults.push(r); }

  section('Maps');
  for (const r of benchMaps()) { console.log(formatResult(r)); allResults.push(r); }

  section('Merkle');
  for (const r of benchMerkle()) { console.log(formatResult(r)); allResults.push(r); }

  section('Storage');
  for (const r of benchStorage()) { console.log(formatResult(r)); allResults.push(r); }

  section('Sync');
  for (const r of benchSync()) { console.log(formatResult(r)); allResults.push(r); }

  section('Serialization');
  for (const r of benchSerialization()) { console.log(formatResult(r)); allResults.push(r); }

  section('Summary');
  const fastest = allResults.reduce((a, b) => a.opsPerSec > b.opsPerSec ? a : b);
  const slowest = allResults.reduce((a, b) => a.opsPerSec < b.opsPerSec ? a : b);
  console.log(`  Total benchmarks: ${allResults.length}`);
  console.log(`  Fastest: ${fastest.name} (${fastest.opsPerSec.toLocaleString()} ops/s)`);
  console.log(`  Slowest: ${slowest.name} (${slowest.opsPerSec.toLocaleString()} ops/s)`);
  console.log();
}

main();