import { NodeId, CRDTState } from '../core/types';
import { BoundaryExceededError } from '../core/errors';
import { PNCounter, PNCounterState } from './pn-counter';

export interface BoundedCounterState extends CRDTState {
  type: 'bounded-counter';
  counter: PNCounterState;
  upperBound: number | null;
  lowerBound: number | null;
  quota: Record<string, number>;
  transferLog: Array<{ from: string; to: string; amount: number; seq: number }>;
}

export class BoundedCounter {
  private _nodeId: NodeId;
  private _counter: PNCounter;
  private _upperBound: number | null;
  private _lowerBound: number | null;
  private _quota: Map<NodeId, number>;
  private _transferLog: Array<{ from: NodeId; to: NodeId; amount: number; seq: number }>;
  private _transferSeq: number;

  constructor(
    nodeId: NodeId,
    options?: { upper?: number; lower?: number; initialQuota?: number }
  ) {
    this._nodeId = nodeId;
    this._counter = new PNCounter(nodeId);
    this._upperBound = options?.upper ?? null;
    this._lowerBound = options?.lower ?? null;
    this._quota = new Map([[nodeId, options?.initialQuota ?? Infinity]]);
    this._transferLog = [];
    this._transferSeq = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  value(): number {
    return this._counter.value();
  }

  localQuota(): number {
    return this._quota.get(this._nodeId) ?? 0;
  }

  increment(amount = 1): number {
    const newVal = this.value() + amount;
    if (this._upperBound !== null && newVal > this._upperBound) {
      throw new BoundaryExceededError(newVal, this._upperBound, 'upper');
    }
    const quota = this._quota.get(this._nodeId) ?? 0;
    if (quota < amount && isFinite(quota)) {
      throw new BoundaryExceededError(amount, quota, 'upper');
    }
    this._counter.increment(amount);
    if (isFinite(quota)) {
      this._quota.set(this._nodeId, quota - amount);
    }
    return this.value();
  }

  decrement(amount = 1): number {
    const newVal = this.value() - amount;
    if (this._lowerBound !== null && newVal < this._lowerBound) {
      throw new BoundaryExceededError(newVal, this._lowerBound, 'lower');
    }
    this._counter.decrement(amount);
    const quota = this._quota.get(this._nodeId) ?? 0;
    if (isFinite(quota)) {
      this._quota.set(this._nodeId, quota + amount);
    }
    return this.value();
  }

  transferQuota(to: NodeId, amount: number): void {
    const localQuota = this._quota.get(this._nodeId) ?? 0;
    if (isFinite(localQuota) && localQuota < amount) {
      throw new BoundaryExceededError(amount, localQuota, 'upper');
    }
    if (isFinite(localQuota)) {
      this._quota.set(this._nodeId, localQuota - amount);
    }
    const targetQuota = this._quota.get(to) ?? 0;
    this._quota.set(to, targetQuota + amount);
    this._transferSeq++;
    this._transferLog.push({
      from: this._nodeId,
      to,
      amount,
      seq: this._transferSeq,
    });
  }

  withinBounds(): boolean {
    const v = this.value();
    if (this._upperBound !== null && v > this._upperBound) return false;
    if (this._lowerBound !== null && v < this._lowerBound) return false;
    return true;
  }

  distanceToBound(direction: 'upper' | 'lower'): number | null {
    const v = this.value();
    if (direction === 'upper') {
      return this._upperBound !== null ? this._upperBound - v : null;
    }
    return this._lowerBound !== null ? v - this._lowerBound : null;
  }

  bounds(): { upper: number | null; lower: number | null } {
    return { upper: this._upperBound, lower: this._lowerBound };
  }

  setBounds(upper: number | null, lower: number | null): void {
    this._upperBound = upper;
    this._lowerBound = lower;
  }

  merge(remote: BoundedCounterState): void {
    this._counter.merge(remote.counter);
    for (const [node, quota] of Object.entries(remote.quota)) {
      const current = this._quota.get(node) ?? 0;
      this._quota.set(node, Math.max(current, quota));
    }
    const existingSeqs = new Set(this._transferLog.map(t => t.seq));
    for (const transfer of remote.transferLog) {
      if (!existingSeqs.has(transfer.seq)) {
        this._transferLog.push(transfer);
        this._transferSeq = Math.max(this._transferSeq, transfer.seq);
      }
    }
    if (remote.upperBound !== null) {
      this._upperBound = this._upperBound !== null
        ? Math.min(this._upperBound, remote.upperBound)
        : remote.upperBound;
    }
    if (remote.lowerBound !== null) {
      this._lowerBound = this._lowerBound !== null
        ? Math.max(this._lowerBound, remote.lowerBound)
        : remote.lowerBound;
    }
  }

  state(): BoundedCounterState {
    const quota: Record<string, number> = {};
    for (const [k, v] of this._quota) quota[k] = v;
    return {
      type: 'bounded-counter',
      counter: this._counter.state(),
      upperBound: this._upperBound,
      lowerBound: this._lowerBound,
      quota,
      transferLog: this._transferLog.slice(),
    };
  }

  totalQuota(): number {
    let sum = 0;
    for (const v of this._quota.values()) {
      if (isFinite(v)) sum += v;
    }
    return sum;
  }

  transferCount(): number {
    return this._transferLog.length;
  }

  clone(): BoundedCounter {
    const cloned = new BoundedCounter(this._nodeId);
    cloned._counter = this._counter.clone();
    cloned._upperBound = this._upperBound;
    cloned._lowerBound = this._lowerBound;
    cloned._quota = new Map(this._quota);
    cloned._transferLog = [...this._transferLog];
    cloned._transferSeq = this._transferSeq;
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}