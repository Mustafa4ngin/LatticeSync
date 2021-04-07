import { NodeId, CRDTState } from '../core/types';
import { VectorClock, CausalOrder } from '../clocks/vector-clock';

export interface MVRegisterValue<T> {
  value: T;
  vectorClock: Record<string, number>;
  nodeId: NodeId;
}

export interface MVRegisterState<T = unknown> extends CRDTState {
  type: 'mv-register';
  values: MVRegisterValue<T>[];
}

export class MVRegister<T = unknown> {
  private _nodeId: NodeId;
  private _values: Array<{ value: T; clock: VectorClock }>;
  private _clock: VectorClock;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._values = [];
    this._clock = new VectorClock(nodeId);
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  value(): T | undefined {
    if (this._values.length === 0) return undefined;
    if (this._values.length === 1) return this._values[0].value;
    let best = this._values[0];
    for (let i = 1; i < this._values.length; i++) {
      const cmp = this._values[i].clock.compare(best.clock);
      if (cmp === CausalOrder.After) {
        best = this._values[i];
      }
    }
    return best.value;
  }

  values(): T[] {
    return this._values.map(v => v.value);
  }

  isConflicted(): boolean {
    if (this._values.length <= 1) return false;
    for (let i = 0; i < this._values.length; i++) {
      for (let j = i + 1; j < this._values.length; j++) {
        if (this._values[i].clock.isConcurrent(this._values[j].clock)) {
          return true;
        }
      }
    }
    return false;
  }

  conflictCount(): number {
    return this._values.length;
  }

  set(value: T): void {
    this._clock.increment();
    this._values = [{ value, clock: this._clock.clone() }];
  }

  merge(remote: MVRegisterState<T>): void {
    const remoteEntries = remote.values.map(v => ({
      value: v.value,
      clock: VectorClock.fromState(v.nodeId, { entries: v.vectorClock }),
    }));

    const allEntries = [...this._values, ...remoteEntries];
    const dominated = new Uint8Array(allEntries.length);

    for (let i = 0; i < allEntries.length; i++) {
      if (dominated[i]) continue;
      for (let j = i + 1; j < allEntries.length; j++) {
        if (dominated[j]) continue;
        const cmp = allEntries[i].clock.compare(allEntries[j].clock);
        if (cmp === CausalOrder.After) {
          dominated[j] = 1;
        } else if (cmp === CausalOrder.Before) {
          dominated[i] = 1;
          break;
        } else if (cmp === CausalOrder.Equal) {
          dominated[j] = 1;
        }
      }
    }

    this._values = [];
    for (let i = 0; i < allEntries.length; i++) {
      if (!dominated[i]) this._values.push(allEntries[i]);
    }
    for (const entry of remoteEntries) {
      this._clock.mergeInPlace(entry.clock);
    }
  }

  resolve(resolver: (values: T[]) => T): void {
    if (this._values.length <= 1) return;
    const resolved = resolver(this._values.map(v => v.value));
    this._clock.increment();
    this._values = [{ value: resolved, clock: this._clock.clone() }];
  }

  state(): MVRegisterState<T> {
    return {
      type: 'mv-register',
      values: this._values.map(v => ({
        value: v.value,
        vectorClock: v.clock.state().entries,
        nodeId: this._nodeId,
      })),
    };
  }

  vectorClock(): VectorClock {
    return this._clock.clone();
  }

  isEmpty(): boolean {
    return this._values.length === 0;
  }

  clone(): MVRegister<T> {
    const cloned = new MVRegister<T>(this._nodeId);
    cloned._values = this._values.map(v => ({
      value: v.value,
      clock: v.clock.clone(),
    }));
    cloned._clock = this._clock.clone();
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}