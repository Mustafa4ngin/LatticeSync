# LatticeSync — Developer Notes

## Overview
LatticeSync is a Conflict-free Replicated Data Types (CRDT) engine written in TypeScript. It provides mathematically proven convergent data structures for building distributed systems that synchronize without coordination.

**Language**: TypeScript  
**Test Framework**: Jest + ts-jest  
**Build**: `npm run build` (tsc)  
**Test**: `npm test` (jest --forceExit)  
**LOC**: ~8,700  
**Tests**: 471 (all passing)  
**Source files**: 42  

## Module Structure

### src/core/ — Core Infrastructure
| File | LOC | Description |
|------|-----|-------------|
| types.ts | ~150 | Base types (NodeId, CRDTState, Operation), CausalContext helpers, Lattice interfaces (MaxLattice, MinLattice, BoolOrLattice, SetUnionLattice, MapMaxLattice) |
| errors.ts | ~90 | Error hierarchy: LatticeSyncError, CausalityViolationError, MergeConflictError, SerializationError, StorageError, BoundaryExceededError, InvalidOperationError, CompactionError, IntegrityError |
| version.ts | ~90 | VersionStamp (nodeId + counter + wallClock), VersionVector with merge/dominates/equals/concurrent/descends |
| config.ts | ~25 | LatticeSyncConfig interface, DEFAULT_CONFIG, mergeConfig |
| utils.ts | ~30 | deepClone, mapToObject, objectToMap, sortedKeys, arrayEqual, clamp |

### src/clocks/ — Logical Clock Implementations
| File | LOC | Description |
|------|-----|-------------|
| lamport.ts | ~100 | Lamport scalar clock with tick/send/receive, history tracking, fork, serialize/deserialize |
| vector-clock.ts | ~190 | VectorClock with increment, merge (immutable + in-place), compare (CausalOrder enum), diff, delta, prune, intersect |
| hlc.ts | ~160 | Hybrid Logical Clock combining physical + logical components, drift detection with configurable maxDrift, fork |
| interval-tree-clock.ts | ~130 | Interval Tree Clock (ITC) — advanced clock supporting dynamic node creation via fork/join without coordination |

### src/counters/ — Counter CRDTs
| File | LOC | Description |
|------|-----|-------------|
| g-counter.ts | ~110 | Grow-only counter with per-node entries, merge (max per node), delta, version tracking |
| pn-counter.ts | ~100 | Positive-Negative counter composed of two GCounters, supports increment/decrement |
| bounded-counter.ts | ~170 | Counter with upper/lower bounds, per-node quota system, quota transfer between nodes |

### src/sets/ — Set CRDTs
| File | LOC | Description |
|------|-----|-------------|
| g-set.ts | ~100 | Grow-only set (add-only), union, intersection, difference, subset checks |
| two-phase-set.ts | ~110 | 2P-Set with add+remove phases, tombstone tracking, no re-add after remove |
| or-set.ts | ~200 | Observed-Remove set with unique tags per add, add-wins semantics on concurrent add/remove, tombstone compaction |
| lww-set.ts | ~180 | Last-Writer-Wins Element Set using HLC timestamps, configurable add/remove bias |

### src/registers/ — Register CRDTs
| File | LOC | Description |
|------|-----|-------------|
| lww-register.ts | ~120 | LWW Register with HLC timestamps, value history tracking, age calculation |
| mv-register.ts | ~130 | Multi-Value Register preserving all concurrent values, custom conflict resolution via resolve() callback |

### src/maps/ — Map CRDTs
| File | LOC | Description |
|------|-----|-------------|
| lww-map.ts | ~190 | LWW-Map with per-key HLC timestamps, delete support, delta computation, tombstone compaction |
| or-map.ts | ~220 | OR-Map with unique tags per key-value, add-wins semantics, tombstone tracking, concurrent value retrieval |

### src/sync/ — Synchronization Protocol
| File | LOC | Description |
|------|-----|-------------|
| delta-state.ts | ~140 | Delta state buffer with per-peer batch preparation, acknowledgment tracking, GC of acknowledged deltas |
| operation-log.ts | ~160 | Causally-ordered operation log with causal dependency tracking, filtering by node/type/key, pending buffer |
| anti-entropy.ts | ~220 | Anti-entropy protocol with peer management, Bloom filter for set reconciliation, concurrent sync limits, round tracking |
| peer-registry.ts | ~75 | Peer registration with heartbeat tracking, stale peer detection and pruning |

### src/storage/ — Persistence Layer
| File | LOC | Description |
|------|-----|-------------|
| snapshot.ts | ~160 | Snapshot manager with checksum verification, serialization, pruning, max snapshot limits |
| wal.ts | ~180 | Write-Ahead Log with LSN tracking, flush/checkpoint, replay with integrity verification, compaction |
| compaction.ts | ~160 | Tombstone-based compaction with configurable policies, global stable cut computation via peer version vectors |
| metrics.ts | ~65 | Storage operation metrics collector (snapshots, WAL entries, compactions, bytes) |

### src/merkle/ — Hash Trees and History
| File | LOC | Description |
|------|-----|-------------|
| hash.ts | ~60 | FNV-1a hash functions (32/64 bit), hash pairing (order-independent), fingerprinting, verification |
| merkle-tree.ts | ~190 | Full Merkle tree: build from data, proof generation, proof verification, diff detection, serialization |
| dag.ts | ~240 | Merkle-DAG for history tracking: append with content-addressed hashing, ancestors/descendants, LCA, topological sort, merge |
| bloom-filter.ts | ~70 | Standalone Bloom filter for set reconciliation with configurable size/hash count, merge, false positive estimation |

## Module Dependencies

```
core ← clocks ← counters
                 sets ← or-set uses VectorClock
                 lww-set uses HLC
                 registers ← lww-register uses HLC
                              mv-register uses VectorClock
                 maps ← lww-map uses HLC
                         or-map uses VectorClock
         sync ← delta-state uses VectorClock
                 operation-log uses VectorClock
                 anti-entropy uses DeltaStateManager, VectorClock
         storage ← snapshot uses core errors
                    wal uses core errors
                    compaction uses VectorClock
         merkle ← dag uses hash functions
                   merkle-tree uses hash functions
                   bloom-filter uses hash functions
```

**Cross-cutting concerns:**
- Changing VectorClock comparison logic affects: ORSet, MVRegister, ORMap, DeltaStateManager, OperationLog, CompactionManager
- Changing HLC comparison/timestamp format affects: LWWSet, LWWRegister, LWWMap
- Changing CRDTState interface affects: ALL modules (it's the universal state type)
- Changing hash functions affects: MerkleTree, MerkleDAG, BloomFilter, SnapshotManager, WAL

## Task Writing Notes

- **Counter tasks**: Focus on multi-node merge scenarios. BoundedCounter quota transfer is the most complex part (bounded-counter.ts:60-90).
- **Set tasks**: ORSet tag management (or-set.ts:45-70) is tricky — unique tags per add, tombstone on remove. LWWSet bias behavior (lww-set.ts:140-150) is subtle.
- **Register tasks**: MVRegister conflict detection (mv-register.ts:50-70) uses VectorClock comparison to determine if values are concurrent. The resolve() API is unique.
- **Map tasks**: ORMap set() replaces old tags with a new one atomically (or-map.ts:65-80). LWWMap delete/re-add requires comparing timestamps.
- **Sync tasks**: AntiEntropy bloom filter integration (anti-entropy.ts:140-170) is algorithmically interesting. OperationLog causal delivery (operation-log.ts:70-100) buffers out-of-order messages.
- **Storage tasks**: WAL replay with checksum verification (wal.ts:120-135). CompactionManager global stable cut (compaction.ts:100-120) is the most complex storage algorithm.
- **Merkle tasks**: MerkleTree proof generation (merkle-tree.ts:80-120) builds a proof path. DAG LCA (dag.ts:110-130) uses depth-first ancestor search.

## Dockerfile
`environment/Dockerfile` — based on `node:20.13.1-slim`, installs git, runs `npm ci`.