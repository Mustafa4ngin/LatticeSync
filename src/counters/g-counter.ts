import { NodeId, CRDTState } from '../core/types';
import { VersionVector } from '../core/version';

export interface GCounterState extends CRDTState {
  type: 'g-counter';
  entries: Record<string, number>;
}

export class GCounter {
  private _nodeId: NodeId;
  private _entries: Map<NodeId, number>;
  private _version: VersionVector;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._entries = new Map([[nodeId, 0]]);
    this._version = new VersionVector(new Map([[nodeId, 0]]));
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  value(): number {
    let sum = 0;
    for (const v of this._entries.values()) sum += v;
    return sum;
  }

  increment(amount = 1): number {
    if (amount <= 0) {
      throw new Error('GCounter increment amount must be positive');
    }
    const current = this._entries.get(this._nodeId) ?? 0;
    this._entries.set(this._nodeId, current + amount);
    this._version.increment(this._nodeId);
    return this.value();
  }

  localValue(): number {
    return this._entries.get(this._nodeId) ?? 0;
  }

  nodeValue(nodeId: NodeId): number {
    return this._entries.get(nodeId) ?? 0;
  }

  nodeCount(): number {
    return this._entries.size;
  }

  nodes(): NodeId[] {
    return [...this._entries.keys()];
  }

  merge(remote: GCounterState): void {
    for (const [node, value] of Object.entries(remote.entries)) {
      const current = this._entries.get(node) ?? 0;
      this._entries.set(node, Math.max(current, value));
    }
  }

  state(): GCounterState {
    const entries: Record<string, number> = {};
    for (const [k, v] of this._entries) entries[k] = v;
    return { type: 'g-counter', entries };
  }

  delta(since: GCounterState): GCounterState {
    const entries: Record<string, number> = {};
    for (const [node, value] of this._entries) {
      const sinceValue = since.entries[node] ?? 0;
      if (value > sinceValue) {
        entries[node] = value;
      }
    }
    return { type: 'g-counter', entries };
  }

  version(): VersionVector {
    return this._version.clone();
  }

  clone(): GCounter {
    const cloned = new GCounter(this._nodeId);
    cloned._entries = new Map(this._entries);
    cloned._version = this._version.clone();
    return cloned;
  }

  reset(): void {
    this._entries = new Map([[this._nodeId, 0]]);
    this._version = new VersionVector(new Map([[this._nodeId, 0]]));
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize(nodeId: NodeId, data: string): GCounter {
    const state: GCounterState = JSON.parse(data);
    const counter = new GCounter(nodeId);
    counter.merge(state);
    return counter;
  }

  static fromState(nodeId: NodeId, state: GCounterState): GCounter {
    const counter = new GCounter(nodeId);
    counter.merge(state);
    return counter;
  }
}