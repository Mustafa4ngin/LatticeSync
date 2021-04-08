import { NodeId } from '../core/types';

export interface VectorClockState {
  entries: Record<string, number>;
}

export enum CausalOrder {
  Before = -1,
  Concurrent = 0,
  After = 1,
  Equal = 2,
}

export class VectorClock {
  private _entries: Map<NodeId, number>;
  private _nodeId: NodeId;

  constructor(nodeId: NodeId, entries?: Map<NodeId, number>) {
    this._nodeId = nodeId;
    this._entries = new Map(entries ?? []);
    if (!this._entries.has(nodeId)) {
      this._entries.set(nodeId, 0);
    }
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._entries.size;
  }

  get(nodeId: NodeId): number {
    return this._entries.get(nodeId) ?? 0;
  }

  increment(): number {
    const next = this.get(this._nodeId) + 1;
    this._entries.set(this._nodeId, next);
    return next;
  }

  set(nodeId: NodeId, value: number): void {
    this._entries.set(nodeId, value);
  }

  merge(other: VectorClock): VectorClock {
    const merged = new Map(this._entries);
    for (const [node, counter] of other._entries) {
      merged.set(node, Math.max(merged.get(node) ?? 0, counter));
    }
    return new VectorClock(this._nodeId, merged);
  }

  mergeInPlace(other: VectorClock): void {
    for (const [node, counter] of other._entries) {
      this._entries.set(node, Math.max(this.get(node), counter));
    }
  }

  compare(other: VectorClock): CausalOrder {
    let aGreater = false;
    let bGreater = false;
    for (const [node, a] of this._entries) {
      const b = other.get(node);
      if (a > b) aGreater = true;
      else if (b > a) bGreater = true;
      if (aGreater && bGreater) return CausalOrder.Concurrent;
    }
    for (const [node, b] of other._entries) {
      if (this._entries.has(node)) continue;
      if (b > 0) bGreater = true;
      if (aGreater && bGreater) return CausalOrder.Concurrent;
    }
    if (!aGreater && !bGreater) return CausalOrder.Equal;
    if (aGreater && !bGreater) return CausalOrder.After;
    return CausalOrder.Before;
  }

  happensBefore(other: VectorClock): boolean {
    return this.compare(other) === CausalOrder.Before;
  }

  happensAfter(other: VectorClock): boolean {
    return this.compare(other) === CausalOrder.After;
  }

  isConcurrent(other: VectorClock): boolean {
    return this.compare(other) === CausalOrder.Concurrent;
  }

  isEqual(other: VectorClock): boolean {
    return this.compare(other) === CausalOrder.Equal;
  }

  dominates(other: VectorClock): boolean {
    const cmp = this.compare(other);
    return cmp === CausalOrder.After || cmp === CausalOrder.Equal;
  }

  descends(other: VectorClock): boolean {
    return this.compare(other) === CausalOrder.After;
  }

  diff(other: VectorClock): Map<NodeId, number> {
    const result = new Map<NodeId, number>();
    for (const [node, counter] of this._entries) {
      const otherCounter = other.get(node);
      if (counter > otherCounter) {
        result.set(node, counter - otherCounter);
      }
    }
    return result;
  }

  delta(since: VectorClock): Map<NodeId, number> {
    const result = new Map<NodeId, number>();
    for (const [node, counter] of this._entries) {
      const sinceCounter = since.get(node);
      if (counter > sinceCounter) {
        result.set(node, counter);
      }
    }
    return result;
  }

  sum(): number {
    let total = 0;
    for (const v of this._entries.values()) total += v;
    return total;
  }

  max(): number {
    let m = 0;
    for (const v of this._entries.values()) {
      if (v > m) m = v;
    }
    return m;
  }

  nodes(): NodeId[] {
    return [...this._entries.keys()];
  }

  prune(activeNodes: Set<NodeId>): VectorClock {
    const pruned = new Map<NodeId, number>();
    for (const [node, counter] of this._entries) {
      if (activeNodes.has(node)) {
        pruned.set(node, counter);
      }
    }
    if (!pruned.has(this._nodeId)) {
      pruned.set(this._nodeId, 0);
    }
    return new VectorClock(this._nodeId, pruned);
  }

  intersect(other: VectorClock): VectorClock {
    const result = new Map<NodeId, number>();
    for (const [node, counter] of this._entries) {
      if (other._entries.has(node)) {
        result.set(node, Math.min(counter, other.get(node)));
      }
    }
    if (!result.has(this._nodeId)) {
      result.set(this._nodeId, 0);
    }
    return new VectorClock(this._nodeId, result);
  }

  clone(): VectorClock {
    return new VectorClock(this._nodeId, new Map(this._entries));
  }

  state(): VectorClockState {
    const entries: Record<string, number> = {};
    for (const [k, v] of this._entries) entries[k] = v;
    return { entries };
  }

  serialize(): string {
    return JSON.stringify({
      nodeId: this._nodeId,
      entries: Object.fromEntries(this._entries),
    });
  }

  static deserialize(data: string): VectorClock {
    const parsed = JSON.parse(data);
    const entries = new Map<string, number>(Object.entries(parsed.entries));
    return new VectorClock(parsed.nodeId, entries);
  }

  static fromState(nodeId: NodeId, state: VectorClockState): VectorClock {
    return new VectorClock(nodeId, new Map(Object.entries(state.entries)));
  }
}