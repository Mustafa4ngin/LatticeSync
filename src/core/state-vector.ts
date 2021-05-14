import { NodeId } from './types';

export class StateVector {
  private _entries: Map<NodeId, number>;

  constructor(entries?: Map<NodeId, number>) {
    this._entries = new Map(entries ?? []);
  }

  get(nodeId: NodeId): number {
    return this._entries.get(nodeId) ?? 0;
  }

  set(nodeId: NodeId, value: number): void {
    this._entries.set(nodeId, value);
  }

  advance(nodeId: NodeId): number {
    const next = this.get(nodeId) + 1;
    this._entries.set(nodeId, next);
    return next;
  }

  merge(other: StateVector): StateVector {
    const result = new Map(this._entries);
    for (const [node, val] of other._entries) {
      result.set(node, Math.max(result.get(node) ?? 0, val));
    }
    return new StateVector(result);
  }

  mergeInPlace(other: StateVector): void {
    for (const [node, val] of other._entries) {
      this._entries.set(node, Math.max(this.get(node), val));
    }
  }

  diff(other: StateVector): Map<NodeId, number> {
    const result = new Map<NodeId, number>();
    for (const [node, val] of this._entries) {
      const otherVal = other.get(node);
      if (val > otherVal) result.set(node, val - otherVal);
    }
    return result;
  }

  missingFrom(other: StateVector): Map<NodeId, [number, number]> {
    const result = new Map<NodeId, [number, number]>();
    for (const [node, val] of other._entries) {
      const localVal = this.get(node);
      if (val > localVal) result.set(node, [localVal + 1, val]);
    }
    return result;
  }

  dominates(other: StateVector): boolean {
    for (const [node, val] of other._entries) {
      if (this.get(node) < val) return false;
    }
    return true;
  }

  isEqual(other: StateVector): boolean {
    const allNodes = new Set([...this._entries.keys(), ...other._entries.keys()]);
    for (const node of allNodes) {
      if (this.get(node) !== other.get(node)) return false;
    }
    return true;
  }

  sum(): number {
    let total = 0;
    for (const v of this._entries.values()) total += v;
    return total;
  }

  nodes(): NodeId[] {
    return [...this._entries.keys()];
  }

  get size(): number {
    return this._entries.size;
  }

  clone(): StateVector {
    return new StateVector(new Map(this._entries));
  }

  toRecord(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [k, v] of this._entries) result[k] = v;
    return result;
  }

  static fromRecord(record: Record<string, number>): StateVector {
    return new StateVector(new Map(Object.entries(record)));
  }
}