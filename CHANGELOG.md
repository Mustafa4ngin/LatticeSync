# Changelog

All notable changes to LatticeSync will be documented in this file.

## [1.2.0] - 2025-05-09

### Added
- **Benchmark suite** with 39 benchmarks covering all CRDT types, clocks, merkle, storage, sync
- **CRDTEventEmitter** for observable change notifications with pause/resume and typed events
- **TokenBucketRateLimiter** for sync flow control with configurable refill rates
- **RetryBackoff** with constant, linear, and exponential strategies plus jitter
- **SyncScheduler** for priority-based sync task management with rate limiting
- **NetworkSimulator** for testing distributed scenarios with latency, jitter, packet loss, partitions
- **Replicator** for multi-CRDT unified sync coordination between nodes
- **CRDTRegistry** for type-safe factory pattern with category filtering
- **StatePersistence** with pluggable adapter interface and integrity verification
- **MemoryPersistenceAdapter** for in-memory storage
- **CRDT property tests** validating commutativity, associativity, idempotency laws
- **GitHub Actions CI** with Node 18/20/22 matrix testing

### Performance
- MerkleDAG depth memoization (O(N) instead of O(2^D))
- OperationLog splice → filter elimination (O(N) instead of O(N²))
- DeltaStateManager incremental byte tracking (avoid JSON.stringify of full buffer)
- HLC ring buffer for drift history (O(1) instead of O(N) shift)
- LWWRegister dedup Set + merge-sort
- ORSet reverse value index for O(1) has/remove/size
- WAL binary search + multi-index (LSN, key, type)
- VectorClock allocation-free compare
- 34 performance optimizations applied (34/34 resolved)

## [1.1.0] - 2025-04-20

### Added
- Interval Tree Clock (ITC) implementation
- Full test coverage for all modules

## [1.0.0] - 2025-03-15

### Added
- Initial release with 11 CRDT types
- Vector clocks, HLC, Lamport clocks
- Merkle tree, Merkle DAG, Bloom filter
- Delta-state synchronization
- Anti-entropy protocol
- WAL and snapshot storage
- Compaction manager