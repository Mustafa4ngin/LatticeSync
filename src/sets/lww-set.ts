import { NodeId, CRDTState } from '../core/types';
import { HybridLogicalClock, HLCTimestamp } from '../clocks/hlc';

export interface LWWSetEntry<T> {
  value: T;
  addTimestamp: HLCTimestamp;
  removeTimestamp: HLCTimestamp | null;
}

export interface LWWSetState<T = string> extends CRDTState {
  type: 'lww-set';
  entries: Array<{
    value: T;
    addTimestamp: HLCTimestamp;
    removeTimestamp: HLCTimestamp | null;
  }>;
  bias: 'add' | 'remove';
}

export class LWWSet<T = string> {
  private _nodeId: NodeId;
  private _entries: Map<string, LWWSetEntry<T>>;
  private _clock: HybridLogicalClock;
  private _bias: 'add' | 'remove';
  private _keyCache: WeakMap<object, string>;

  constructor(nodeId: NodeId, options?: { bias?: 'add' | 'remove'; physicalClock?: () => number }) {
    this._nodeId = nodeId;
    this._entries = new Map();
    this._clock = new HybridLogicalClock(nodeId, { physicalClock: options?.physicalClock });
    this._bias = options?.bias ?? 'add';
    this._keyCache = new WeakMap();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get bias(): 'add' | 'remove' {
    return this._bias;
  }

  get size(): number {
    let count = 0;
    for (const entry of this._entries.values()) {
      if (this._isActive(entry)) count++;
    }
    return count;
  }

  add(value: T): HLCTimestamp {
    const key = this._valueKey(value);
    const ts = this._clock.now();
    const existing = this._entries.get(key);
    if (!existing || HybridLogicalClock.compare(ts, existing.addTimestamp) > 0) {
      this._entries.set(key, {
        value,
        addTimestamp: ts,
        removeTimestamp: existing?.removeTimestamp ?? null,
      });
    }
    return ts;
  }

  remove(value: T): HLCTimestamp | null {
    const key = this._valueKey(value);
    const existing = this._entries.get(key);
    if (!existing) return null;
    const ts = this._clock.now();
    if (!existing.removeTimestamp || HybridLogicalClock.compare(ts, existing.removeTimestamp) > 0) {
      this._entries.set(key, {
        ...existing,
        removeTimestamp: ts,
      });
    }
    return ts;
  }

  has(value: T): boolean {
    const key = this._valueKey(value);
    const entry = this._entries.get(key);
    if (!entry) return false;
    return this._isActive(entry);
  }

  elements(): T[] {
    const result: T[] = [];
    for (const entry of this._entries.values()) {
      if (this._isActive(entry)) result.push(entry.value);
    }
    return result;
  }

  allEntries(): Array<{ value: T; active: boolean }> {
    const result: Array<{ value: T; active: boolean }> = [];
    for (const entry of this._entries.values()) {
      result.push({ value: entry.value, active: this._isActive(entry) });
    }
    return result;
  }

  totalEntries(): number {
    return this._entries.size;
  }

  merge(remote: LWWSetState<T>): void {
    for (const remoteEntry of remote.entries) {
      const key = this._valueKey(remoteEntry.value);
      const local = this._entries.get(key);
      if (!local) {
        this._entries.set(key, {
          value: remoteEntry.value,
          addTimestamp: remoteEntry.addTimestamp,
          removeTimestamp: remoteEntry.removeTimestamp,
        });
      } else {
        const mergedAdd = HybridLogicalClock.compare(remoteEntry.addTimestamp, local.addTimestamp) > 0
          ? remoteEntry.addTimestamp
          : local.addTimestamp;
        let mergedRemove: HLCTimestamp | null = local.removeTimestamp;
        if (remoteEntry.removeTimestamp) {
          if (!mergedRemove || HybridLogicalClock.compare(remoteEntry.removeTimestamp, mergedRemove) > 0) {
            mergedRemove = remoteEntry.removeTimestamp;
          }
        }
        this._entries.set(key, {
          value: HybridLogicalClock.compare(remoteEntry.addTimestamp, local.addTimestamp) > 0
            ? remoteEntry.value
            : local.value,
          addTimestamp: mergedAdd,
          removeTimestamp: mergedRemove,
        });
      }
    }
  }

  state(): LWWSetState<T> {
    const entries: LWWSetState<T>['entries'] = [];
    for (const entry of this._entries.values()) {
      entries.push({
        value: entry.value,
        addTimestamp: entry.addTimestamp,
        removeTimestamp: entry.removeTimestamp,
      });
    }
    return { type: 'lww-set', entries, bias: this._bias };
  }

  compact(): number {
    let removed = 0;
    for (const [key, entry] of this._entries) {
      if (!this._isActive(entry)) {
        this._entries.delete(key);
        removed++;
      }
    }
    return removed;
  }

  clone(): LWWSet<T> {
    const cloned = new LWWSet<T>(this._nodeId, { bias: this._bias });
    cloned._entries = new Map(this._entries);
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  private _isActive(entry: LWWSetEntry<T>): boolean {
    if (!entry.removeTimestamp) return true;
    const cmp = HybridLogicalClock.compare(entry.addTimestamp, entry.removeTimestamp);
    if (cmp > 0) return true;
    if (cmp < 0) return false;
    return this._bias === 'add';
  }

  private _valueKey(value: T): string {
    if (typeof value === 'object' && value !== null) {
      const cached = this._keyCache.get(value as object);
      if (cached !== undefined) return cached;
      const key = JSON.stringify(value);
      this._keyCache.set(value as object, key);
      return key;
    }
    return String(value);
  }
}