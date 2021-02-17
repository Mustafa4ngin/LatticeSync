import { NodeId, CRDTState } from '../core/types';

export interface GSetState<T = string> extends CRDTState {
  type: 'g-set';
  elements: T[];
}

export class GSet<T = string> {
  private _nodeId: NodeId;
  private _elements: Set<T>;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._elements = new Set();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._elements.size;
  }

  add(element: T): boolean {
    if (this._elements.has(element)) return false;
    this._elements.add(element);
    return true;
  }

  has(element: T): boolean {
    return this._elements.has(element);
  }

  elements(): T[] {
    return [...this._elements];
  }

  merge(remote: GSetState<T>): void {
    for (const elem of remote.elements) {
      this._elements.add(elem);
    }
  }

  state(): GSetState<T> {
    return { type: 'g-set', elements: [...this._elements] };
  }

  delta(since: GSetState<T>): GSetState<T> {
    const sinceSet = new Set(since.elements);
    const newElements: T[] = [];
    for (const elem of this._elements) {
      if (!sinceSet.has(elem)) newElements.push(elem);
    }
    return { type: 'g-set', elements: newElements };
  }

  union(other: GSet<T>): GSet<T> {
    const result = new GSet<T>(this._nodeId);
    for (const elem of this._elements) result.add(elem);
    for (const elem of other._elements) result.add(elem);
    return result;
  }

  isSubsetOf(other: GSet<T>): boolean {
    for (const elem of this._elements) {
      if (!other.has(elem)) return false;
    }
    return true;
  }

  intersection(other: GSet<T>): T[] {
    const result: T[] = [];
    for (const elem of this._elements) {
      if (other.has(elem)) result.push(elem);
    }
    return result;
  }

  difference(other: GSet<T>): T[] {
    const result: T[] = [];
    for (const elem of this._elements) {
      if (!other.has(elem)) result.push(elem);
    }
    return result;
  }

  clone(): GSet<T> {
    const cloned = new GSet<T>(this._nodeId);
    for (const elem of this._elements) cloned.add(elem);
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize<T = string>(nodeId: NodeId, data: string): GSet<T> {
    const state: GSetState<T> = JSON.parse(data);
    const set = new GSet<T>(nodeId);
    set.merge(state);
    return set;
  }
}