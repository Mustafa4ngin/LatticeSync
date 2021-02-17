import { NodeId, CRDTState } from '../core/types';
import { HybridLogicalClock, HLCTimestamp } from '../clocks/hlc';

export interface LWWRegisterState<T = unknown> extends CRDTState {
  type: 'lww-register';
  value: T;
  timestamp: HLCTimestamp;
  history: Array<{ value: T; timestamp: HLCTimestamp; nodeId: NodeId }>;
}

export class LWWRegister<T = unknown> {
  private _nodeId: NodeId;
  private _value: T;
  private _timestamp: HLCTimestamp;
  private _clock: HybridLogicalClock;
  private _history: Array<{ value: T; timestamp: HLCTimestamp; nodeId: NodeId }>;
  private _maxHistory: number;

  constructor(nodeId: NodeId, initialValue: T, options?: { physicalClock?: () => number; maxHistory?: number }) {
    this._nodeId = nodeId;
    this._clock = new HybridLogicalClock(nodeId, { physicalClock: options?.physicalClock });
    this._timestamp = this._clock.now();
    this._value = initialValue;
    this._maxHistory = options?.maxHistory ?? 50;
    this._history = [{ value: initialValue, timestamp: this._timestamp, nodeId }];
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  value(): T {
    return this._value;
  }

  timestamp(): HLCTimestamp {
    return this._timestamp;
  }

  set(value: T): HLCTimestamp {
    const ts = this._clock.now();
    this._value = value;
    this._timestamp = ts;
    this._history.push({ value, timestamp: ts, nodeId: this._nodeId });
    if (this._history.length > this._maxHistory) {
      this._history = this._history.slice(-this._maxHistory);
    }
    return ts;
  }

  merge(remote: LWWRegisterState<T>): boolean {
    const cmp = HybridLogicalClock.compare(remote.timestamp, this._timestamp);
    if (cmp > 0) {
      this._value = remote.value;
      this._timestamp = remote.timestamp;
      this._clock.receive(remote.timestamp);
      for (const entry of remote.history) {
        const isDuplicate = this._history.some(
          h => HybridLogicalClock.equal(h.timestamp, entry.timestamp)
        );
        if (!isDuplicate) {
          this._history.push(entry);
        }
      }
      this._history.sort((a, b) => HybridLogicalClock.compare(a.timestamp, b.timestamp));
      if (this._history.length > this._maxHistory) {
        this._history = this._history.slice(-this._maxHistory);
      }
      return true;
    }
    if (cmp === 0) {
      this._clock.receive(remote.timestamp);
    }
    return false;
  }

  history(): ReadonlyArray<{ value: T; timestamp: HLCTimestamp; nodeId: NodeId }> {
    return this._history;
  }

  historyLength(): number {
    return this._history.length;
  }

  lastWriter(): NodeId {
    return this._history.length > 0
      ? this._history[this._history.length - 1].nodeId
      : this._nodeId;
  }

  age(now?: number): number {
    return (now ?? Date.now()) - this._timestamp.wallClock;
  }

  state(): LWWRegisterState<T> {
    return {
      type: 'lww-register',
      value: this._value,
      timestamp: this._timestamp,
      history: [...this._history],
    };
  }

  clone(): LWWRegister<T> {
    const cloned = new LWWRegister<T>(this._nodeId, this._value);
    cloned._timestamp = this._timestamp;
    cloned._history = [...this._history];
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}