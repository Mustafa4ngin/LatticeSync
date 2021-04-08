export type NodeId = string;

export type Timestamp = number;

export interface CRDTState {
  readonly type: string;
  [key: string]: unknown;
}

export interface CRDT<S extends CRDTState> {
  readonly nodeId: NodeId;
  state(): S;
  merge(remote: S): void;
  clone(): CRDT<S>;
}

export interface DeltaCRDT<S extends CRDTState, D> extends CRDT<S> {
  delta(since: Timestamp): D;
  applyDelta(delta: D): void;
}

export interface SerializableCRDT<S extends CRDTState> extends CRDT<S> {
  serialize(): Uint8Array;
}

export interface CausalContext {
  readonly nodeId: NodeId;
  readonly clock: Map<NodeId, number>;
}

export function createCausalContext(nodeId: NodeId): CausalContext {
  return { nodeId, clock: new Map([[nodeId, 0]]) };
}

export function advanceCausalContext(ctx: CausalContext): number {
  const current = ctx.clock.get(ctx.nodeId) ?? 0;
  const next = current + 1;
  (ctx.clock as Map<NodeId, number>).set(ctx.nodeId, next);
  return next;
}

export function mergeCausalContexts(a: CausalContext, b: CausalContext): CausalContext {
  const merged = new Map<NodeId, number>(a.clock);
  for (const [node, ts] of b.clock) {
    const existing = merged.get(node) ?? 0;
    merged.set(node, Math.max(existing, ts));
  }
  return { nodeId: a.nodeId, clock: merged };
}

export function dominates(a: CausalContext, b: CausalContext): boolean {
  for (const [node, ts] of b.clock) {
    if ((a.clock.get(node) ?? 0) < ts) return false;
  }
  return true;
}

export function concurrent(a: CausalContext, b: CausalContext): boolean {
  return !dominates(a, b) && !dominates(b, a);
}

export interface Lattice<T> {
  join(a: T, b: T): T;
  bottom(): T;
  leq(a: T, b: T): boolean;
}

export class MaxLattice implements Lattice<number> {
  join(a: number, b: number): number {
    return Math.max(a, b);
  }
  bottom(): number {
    return 0;
  }
  leq(a: number, b: number): boolean {
    return a <= b;
  }
}

export class MinLattice implements Lattice<number> {
  join(a: number, b: number): number {
    return Math.min(a, b);
  }
  bottom(): number {
    return Infinity;
  }
  leq(a: number, b: number): boolean {
    return a >= b;
  }
}

export class BoolOrLattice implements Lattice<boolean> {
  join(a: boolean, b: boolean): boolean {
    return a || b;
  }
  bottom(): boolean {
    return false;
  }
  leq(a: boolean, b: boolean): boolean {
    return !a || b;
  }
}

export class SetUnionLattice<T> implements Lattice<Set<T>> {
  join(a: Set<T>, b: Set<T>): Set<T> {
    const result = new Set(a);
    for (const item of b) result.add(item);
    return result;
  }
  bottom(): Set<T> {
    return new Set();
  }
  leq(a: Set<T>, b: Set<T>): boolean {
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }
}

export class MapMaxLattice<K> implements Lattice<Map<K, number>> {
  join(a: Map<K, number>, b: Map<K, number>): Map<K, number> {
    const result = new Map(a);
    for (const [key, val] of b) {
      result.set(key, Math.max(result.get(key) ?? 0, val));
    }
    return result;
  }
  bottom(): Map<K, number> {
    return new Map();
  }
  leq(a: Map<K, number>, b: Map<K, number>): boolean {
    for (const [key, val] of a) {
      if ((b.get(key) ?? 0) < val) return false;
    }
    return true;
  }
}

export type OperationType = 'add' | 'remove' | 'increment' | 'decrement' | 'set' | 'clear';

export interface Operation {
  readonly type: OperationType;
  readonly nodeId: NodeId;
  readonly timestamp: Timestamp;
  readonly key?: string;
  readonly value?: unknown;
}

export interface SyncMessage {
  readonly senderId: NodeId;
  readonly receiverId: NodeId;
  readonly vectorClock: Map<NodeId, number>;
  readonly payload: Uint8Array | CRDTState;
  readonly messageId: string;
}

export function generateId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Array(16);
  for (let i = 0; i < 16; i++) {
    arr[i] = chars[Math.floor(Math.random() * chars.length)];
  }
  return arr.join('');
}