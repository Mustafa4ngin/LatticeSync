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
  private _historyKeys: Set<string>;
  private _maxHistory: number;

  constructor(nodeId: NodeId, initialValue: T, options?: { physicalClock?: () => number; maxHistory?: number }) {
    this._nodeId = nodeId;
    this._clock = new HybridLogicalClock(nodeId, { physicalClock: options?.physicalClock });
    this._timestamp = this._clock.now();
    this._value = initialValue;
    this._maxHistory = options?.maxHistory ?? 50;
    this._history = [{ value: initialValue, timestamp: this._timestamp, nodeId }];
    this._historyKeys = new Set([HybridLogicalClock.serializeTimestamp(this._timestamp)]);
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
    this._historyKeys.add(HybridLogicalClock.serializeTimestamp(ts));
    if (this._history.length > this._maxHistory) {
      this._history.splice(0, this._history.length - this._maxHistory);
      this._historyKeys.clear();
      for (const h of this._history) {
        this._historyKeys.add(HybridLogicalClock.serializeTimestamp(h.timestamp));
      }
    }
    return ts;
  }

  merge(remote: LWWRegisterState<T>): boolean {
    const cmp = HybridLogicalClock.compare(remote.timestamp, this._timestamp);
    if (cmp > 0) {
      this._value = remote.value;
      this._timestamp = remote.timestamp;
      this._clock.receive(remote.timestamp);
      const newEntries: Array<{ value: T; timestamp: HLCTimestamp; nodeId: NodeId }> = [];
      for (const entry of remote.history) {
        const key = HybridLogicalClock.serializeTimestamp(entry.timestamp);
        if (!this._historyKeys.has(key)) {
          newEntries.push(entry);
          this._historyKeys.add(key);
        }
      }
      if (newEntries.length > 0) {
        newEntries.sort((a, b) => HybridLogicalClock.compare(a.timestamp, b.timestamp));
        const merged: typeof this._history = [];
        let li = 0, ri = 0;
        while (li < this._history.length && ri < newEntries.length) {
          if (HybridLogicalClock.compare(this._history[li].timestamp, newEntries[ri].timestamp) <= 0) {
            merged.push(this._history[li++]);
          } else {
            merged.push(newEntries[ri++]);
          }
        }
        while (li < this._history.length) merged.push(this._history[li++]);
        while (ri < newEntries.length) merged.push(newEntries[ri++]);
        this._history = merged;
      }
      if (this._history.length > this._maxHistory) {
        this._history.splice(0, this._history.length - this._maxHistory);
        this._historyKeys.clear();
        for (const h of this._history) {
          this._historyKeys.add(HybridLogicalClock.serializeTimestamp(h.timestamp));
        }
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
    cloned._historyKeys = new Set(this._historyKeys);
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}