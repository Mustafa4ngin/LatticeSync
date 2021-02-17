import { NodeId, CRDTState } from '../core/types';
import { GCounter, GCounterState } from './g-counter';

export interface PNCounterState extends CRDTState {
  type: 'pn-counter';
  positive: GCounterState;
  negative: GCounterState;
}

export class PNCounter {
  private _nodeId: NodeId;
  private _positive: GCounter;
  private _negative: GCounter;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._positive = new GCounter(nodeId);
    this._negative = new GCounter(nodeId);
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  value(): number {
    return this._positive.value() - this._negative.value();
  }

  positiveValue(): number {
    return this._positive.value();
  }

  negativeValue(): number {
    return this._negative.value();
  }

  increment(amount = 1): number {
    if (amount <= 0) {
      throw new Error('Increment amount must be positive');
    }
    this._positive.increment(amount);
    return this.value();
  }

  decrement(amount = 1): number {
    if (amount <= 0) {
      throw new Error('Decrement amount must be positive');
    }
    this._negative.increment(amount);
    return this.value();
  }

  localPositive(): number {
    return this._positive.localValue();
  }

  localNegative(): number {
    return this._negative.localValue();
  }

  localContribution(): number {
    return this.localPositive() - this.localNegative();
  }

  nodeContribution(nodeId: NodeId): number {
    return this._positive.nodeValue(nodeId) - this._negative.nodeValue(nodeId);
  }

  totalOperations(): number {
    return this._positive.value() + this._negative.value();
  }

  merge(remote: PNCounterState): void {
    this._positive.merge(remote.positive);
    this._negative.merge(remote.negative);
  }

  state(): PNCounterState {
    return {
      type: 'pn-counter',
      positive: this._positive.state(),
      negative: this._negative.state(),
    };
  }

  delta(since: PNCounterState): PNCounterState {
    return {
      type: 'pn-counter',
      positive: this._positive.delta(since.positive),
      negative: this._negative.delta(since.negative),
    };
  }

  clone(): PNCounter {
    const cloned = new PNCounter(this._nodeId);
    cloned._positive = this._positive.clone();
    cloned._negative = this._negative.clone();
    return cloned;
  }

  reset(): void {
    this._positive.reset();
    this._negative.reset();
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize(nodeId: NodeId, data: string): PNCounter {
    const state: PNCounterState = JSON.parse(data);
    const counter = new PNCounter(nodeId);
    counter.merge(state);
    return counter;
  }
}