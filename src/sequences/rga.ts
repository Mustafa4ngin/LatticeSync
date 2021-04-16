import { NodeId, CRDTState } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface RGANodeId {
  nodeId: NodeId;
  seq: number;
}

export interface RGANode<T> {
  id: RGANodeId;
  value: T;
  deleted: boolean;
  parent: RGANodeId | null;
  timestamp: number;
}

export interface RGAState<T = string> extends CRDTState {
  type: 'rga';
  nodes: Array<{
    id: RGANodeId;
    value: T;
    deleted: boolean;
    parent: RGANodeId | null;
    timestamp: number;
  }>;
  vectorClock: Record<string, number>;
}

/**
 * Replicated Growable Array (RGA) CRDT.
 *
 * An ordered sequence CRDT that supports insert, delete, and merge
 * operations for collaborative editing. Each element gets a unique
 * identifier based on its inserting node and sequence number, allowing
 * deterministic conflict resolution for concurrent insertions.
 *
 * Ordering: elements are ordered by their parent chain. Among siblings
 * (same parent), the one with the higher timestamp wins the left position.
 * Ties break by node ID comparison.
 */
export class RGA<T = string> {
  private _nodeId: NodeId;
  private _seq: number;
  private _nodes: Map<string, RGANode<T>>;
  private _order: string[];
  private _clock: VectorClock;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._seq = 0;
    this._nodes = new Map();
    this._order = [];
    this._clock = new VectorClock(nodeId);
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get length(): number {
    let count = 0;
    for (const key of this._order) {
      if (!this._nodes.get(key)!.deleted) count++;
    }
    return count;
  }

  get totalNodes(): number {
    return this._nodes.size;
  }

  get tombstoneCount(): number {
    let count = 0;
    for (const node of this._nodes.values()) {
      if (node.deleted) count++;
    }
    return count;
  }

  insertAt(index: number, value: T): RGANodeId {
    const parentKey = this._findParentForIndex(index);
    return this._insertAfter(parentKey, value);
  }

  insertFirst(value: T): RGANodeId {
    return this._insertAfter(null, value);
  }

  insertLast(value: T): RGANodeId {
    const lastKey = this._findLastVisibleKey();
    return this._insertAfter(lastKey, value);
  }

  deleteAt(index: number): boolean {
    const key = this._visibleKeyAt(index);
    if (!key) return false;
    const node = this._nodes.get(key)!;
    if (node.deleted) return false;
    node.deleted = true;
    this._clock.increment();
    return true;
  }

  getAt(index: number): T | undefined {
    const key = this._visibleKeyAt(index);
    if (!key) return undefined;
    return this._nodes.get(key)!.value;
  }

  toArray(): T[] {
    const result: T[] = [];
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      if (!node.deleted) result.push(node.value);
    }
    return result;
  }

  indexOf(value: T): number {
    let visibleIdx = 0;
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      if (!node.deleted) {
        if (node.value === value) return visibleIdx;
        visibleIdx++;
      }
    }
    return -1;
  }

  merge(remote: RGAState<T>): number {
    let inserted = 0;
    const sorted = [...remote.nodes].sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      if (a.id.seq !== b.id.seq) return a.id.seq - b.id.seq;
      return a.id.nodeId < b.id.nodeId ? -1 : 1;
    });

    for (const remoteNode of sorted) {
      const key = this._nodeKey(remoteNode.id);
      const existing = this._nodes.get(key);

      if (existing) {
        if (remoteNode.deleted && !existing.deleted) {
          existing.deleted = true;
        }
        continue;
      }

      this._nodes.set(key, {
        id: remoteNode.id,
        value: remoteNode.value,
        deleted: remoteNode.deleted,
        parent: remoteNode.parent,
        timestamp: remoteNode.timestamp,
      });

      const insertPos = this._findInsertPosition(remoteNode);
      this._order.splice(insertPos, 0, key);
      inserted++;
    }

    const remoteClock = VectorClock.fromState(this._nodeId, {
      entries: remote.vectorClock,
    });
    this._clock.mergeInPlace(remoteClock);
    return inserted;
  }

  state(): RGAState<T> {
    const nodes: RGAState<T>['nodes'] = [];
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      nodes.push({
        id: node.id,
        value: node.value,
        deleted: node.deleted,
        parent: node.parent,
        timestamp: node.timestamp,
      });
    }
    return {
      type: 'rga',
      nodes,
      vectorClock: this._clock.state().entries,
    };
  }

  compact(): number {
    let removed = 0;
    const newOrder: string[] = [];
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      if (node.deleted) {
        this._nodes.delete(key);
        removed++;
      } else {
        newOrder.push(key);
      }
    }
    this._order = newOrder;
    return removed;
  }

  clone(): RGA<T> {
    const cloned = new RGA<T>(this._nodeId);
    cloned._seq = this._seq;
    cloned._order = [...this._order];
    cloned._clock = this._clock.clone();
    for (const [key, node] of this._nodes) {
      cloned._nodes.set(key, { ...node });
    }
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize<T = string>(nodeId: NodeId, data: string): RGA<T> {
    const state: RGAState<T> = JSON.parse(data);
    const rga = new RGA<T>(nodeId);
    rga.merge(state);
    return rga;
  }

  private _insertAfter(parentKey: string | null, value: T): RGANodeId {
    this._seq++;
    this._clock.increment();
    const id: RGANodeId = { nodeId: this._nodeId, seq: this._seq };
    const key = this._nodeKey(id);
    const parentId = parentKey ? this._nodes.get(parentKey)?.id ?? null : null;

    const node: RGANode<T> = {
      id,
      value,
      deleted: false,
      parent: parentId,
      timestamp: Date.now(),
    };

    this._nodes.set(key, node);
    const insertPos = this._findInsertPosition(node);
    this._order.splice(insertPos, 0, key);
    return id;
  }

  private _findInsertPosition(node: RGANode<T>): number {
    const parentKey = node.parent ? this._nodeKey(node.parent) : null;

    if (!parentKey) {
      let pos = 0;
      for (pos = 0; pos < this._order.length; pos++) {
        const existing = this._nodes.get(this._order[pos])!;
        if (!existing.parent && this._compareNodes(node, existing) > 0) {
          continue;
        }
        break;
      }
      return pos;
    }

    const parentIdx = this._order.indexOf(parentKey);
    if (parentIdx === -1) return this._order.length;

    let pos = parentIdx + 1;
    while (pos < this._order.length) {
      const existing = this._nodes.get(this._order[pos])!;
      const existingParentKey = existing.parent ? this._nodeKey(existing.parent) : null;
      if (existingParentKey === parentKey) {
        if (this._compareNodes(node, existing) > 0) {
          pos++;
          continue;
        }
        break;
      }
      if (existingParentKey && this._isDescendantOf(this._order[pos], parentKey)) {
        pos++;
        continue;
      }
      break;
    }
    return pos;
  }

  private _isDescendantOf(nodeKey: string, ancestorKey: string): boolean {
    let current = nodeKey;
    const visited = new Set<string>();
    while (current) {
      if (visited.has(current)) return false;
      visited.add(current);
      const node = this._nodes.get(current);
      if (!node || !node.parent) return false;
      const parentKey = this._nodeKey(node.parent);
      if (parentKey === ancestorKey) return true;
      current = parentKey;
    }
    return false;
  }

  private _compareNodes(a: RGANode<T>, b: RGANode<T>): number {
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    if (a.id.nodeId !== b.id.nodeId) {
      return a.id.nodeId < b.id.nodeId ? -1 : 1;
    }
    return a.id.seq - b.id.seq;
  }

  private _findParentForIndex(index: number): string | null {
    if (index === 0) return null;
    let visibleIdx = 0;
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      if (!node.deleted) {
        visibleIdx++;
        if (visibleIdx === index) return key;
      }
    }
    return this._findLastVisibleKey();
  }

  private _findLastVisibleKey(): string | null {
    for (let i = this._order.length - 1; i >= 0; i--) {
      const node = this._nodes.get(this._order[i])!;
      if (!node.deleted) return this._order[i];
    }
    return null;
  }

  private _visibleKeyAt(index: number): string | null {
    let visibleIdx = 0;
    for (const key of this._order) {
      const node = this._nodes.get(key)!;
      if (!node.deleted) {
        if (visibleIdx === index) return key;
        visibleIdx++;
      }
    }
    return null;
  }

  private _nodeKey(id: RGANodeId): string {
    return `${id.nodeId}:${id.seq}`;
  }
}