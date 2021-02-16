# LatticeSync

A high-performance Conflict-free Replicated Data Types (CRDT) engine written in TypeScript. LatticeSync provides mathematically proven convergent data structures for building distributed systems that synchronize without coordination.

## Features

- **Clock Primitives**: Lamport timestamps, Vector clocks, Hybrid Logical Clocks (HLC)
- **Counters**: G-Counter, PN-Counter, Bounded Counter with overflow protection
- **Sets**: G-Set, 2P-Set, OR-Set (Observed-Remove), LWW-Element-Set
- **Registers**: LWW-Register, MV-Register (Multi-Value with conflict tracking)
- **Maps**: LWW-Map, OR-Map with nested CRDT support
- **Synchronization**: Delta-state propagation, operation logs with causal ordering, anti-entropy protocol
- **Persistence**: Snapshot serialization, Write-Ahead Log (WAL), state compaction with garbage collection
- **Integrity**: Merkle tree verification, Merkle-DAG history tracking

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

## Test

```bash
npm test
```

## Architecture

LatticeSync is organized into interdependent modules that form a coherent CRDT framework:

```
src/
├── core/        # Base types, error hierarchy, versioning
├── clocks/      # Logical clock implementations
├── counters/    # Counter CRDTs
├── sets/        # Set CRDTs
├── registers/   # Register CRDTs
├── maps/        # Map CRDTs (composed from registers/sets)
├── sync/        # Synchronization protocols
├── storage/     # Persistence and compaction
└── merkle/      # Hash trees and DAG history
```

Each CRDT implements the semilattice merge operation guaranteeing:
- **Commutativity**: merge(a, b) = merge(b, a)
- **Associativity**: merge(merge(a, b), c) = merge(a, merge(b, c))
- **Idempotency**: merge(a, a) = a

## License

MIT