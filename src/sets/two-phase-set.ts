import { NodeId, CRDTState } from '../core/types';
import { InvalidOperationError } from '../core/errors';
import { GSet, GSetState } from './g-set';

export interface TwoPhaseSetState<T = string> extends CRDTState {
  type: '2p-set';
  added: GSetState<T>;
  removed: GSetState<T>;
}

export class TwoPhaseSet<T = string> {
  private _nodeId: NodeId;
  private _added: GSet<T>;
  private _removed: GSet<T>;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._added = new GSet(nodeId);
    this._removed = new GSet(nodeId);
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    let count = 0;
    for (const elem of this._added.elements()) {
      if (!this._removed.has(elem)) count++;
    }
    return count;
  }

  add(element: T): boolean {
    if (this._removed.has(element)) {
      throw new InvalidOperationError('add', 'Element has been removed and cannot be re-added in a 2P-Set');
    }
    return this._added.add(element);
  }

  remove(element: T): boolean {
    if (!this._added.has(element)) {
      throw new InvalidOperationError('remove', 'Element not in add set');
    }
    if (this._removed.has(element)) return false;
    this._removed.add(element);
    return true;
  }

  has(element: T): boolean {
    return this._added.has(element) && !this._removed.has(element);
  }

  elements(): T[] {
    return this._added.elements().filter(e => !this._removed.has(e));
  }

  wasRemoved(element: T): boolean {
    return this._removed.has(element);
  }

  wasEverAdded(element: T): boolean {
    return this._added.has(element);
  }

  tombstoneCount(): number {
    return this._removed.size;
  }

  merge(remote: TwoPhaseSetState<T>): void {
    this._added.merge(remote.added);
    this._removed.merge(remote.removed);
  }

  state(): TwoPhaseSetState<T> {
    return {
      type: '2p-set',
      added: this._added.state(),
      removed: this._removed.state(),
    };
  }

  delta(since: TwoPhaseSetState<T>): TwoPhaseSetState<T> {
    return {
      type: '2p-set',
      added: this._added.delta(since.added),
      removed: this._removed.delta(since.removed),
    };
  }

  clone(): TwoPhaseSet<T> {
    const cloned = new TwoPhaseSet<T>(this._nodeId);
    cloned._added = this._added.clone();
    cloned._removed = this._removed.clone();
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize<T = string>(nodeId: NodeId, data: string): TwoPhaseSet<T> {
    const state: TwoPhaseSetState<T> = JSON.parse(data);
    const set = new TwoPhaseSet<T>(nodeId);
    set.merge(state);
    return set;
  }
}