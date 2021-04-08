import { NodeId, CRDTState } from '../core/types';
import { HybridLogicalClock, HLCTimestamp } from '../clocks/hlc';

export interface LWWMapEntry<V> {
  value: V;
  timestamp: HLCTimestamp;
  removed: boolean;
  removeTimestamp: HLCTimestamp | null;
}

export interface LWWMapState<V = unknown> extends CRDTState {
  type: 'lww-map';
  entries: Record<string, {
    value: V;
    timestamp: HLCTimestamp;
    removed: boolean;
    removeTimestamp: HLCTimestamp | null;
  }>;
}

export class LWWMap<V = unknown> {
  private _nodeId: NodeId;
  private _entries: Map<string, LWWMapEntry<V>>;
  private _clock: HybridLogicalClock;
  private _activeCount: number;

  constructor(nodeId: NodeId, options?: { physicalClock?: () => number }) {
    this._nodeId = nodeId;
    this._entries = new Map();
    this._clock = new HybridLogicalClock(nodeId, { physicalClock: options?.physicalClock });
    this._activeCount = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._activeCount;
  }

  set(key: string, value: V): HLCTimestamp {
    const ts = this._clock.now();
    const existing = this._entries.get(key);
    if (!existing || HybridLogicalClock.compare(ts, existing.timestamp) > 0) {
      const wasActive = existing ? !existing.removed : false;
      this._entries.set(key, {
        value,
        timestamp: ts,
        removed: false,
        removeTimestamp: existing?.removeTimestamp ?? null,
      });
      if (!wasActive) this._activeCount++;
    }
    return ts;
  }

  get(key: string): V | undefined {
    const entry = this._entries.get(key);
    if (!entry || entry.removed) return undefined;
    return entry.value;
  }

  has(key: string): boolean {
    const entry = this._entries.get(key);
    return !!entry && !entry.removed;
  }

  delete(key: string): boolean {
    const entry = this._entries.get(key);
    if (!entry || entry.removed) return false;
    const ts = this._clock.now();
    this._entries.set(key, {
      ...entry,
      removed: true,
      removeTimestamp: ts,
    });
    this._activeCount--;
    return true;
  }

  keys(): string[] {
    const result: string[] = [];
    for (const [key, entry] of this._entries) {
      if (!entry.removed) result.push(key);
    }
    return result;
  }

  values(): V[] {
    const result: V[] = [];
    for (const entry of this._entries.values()) {
      if (!entry.removed) result.push(entry.value);
    }
    return result;
  }

  entries(): Array<[string, V]> {
    const result: Array<[string, V]> = [];
    for (const [key, entry] of this._entries) {
      if (!entry.removed) result.push([key, entry.value]);
    }
    return result;
  }

  merge(remote: LWWMapState<V>): void {
    for (const [key, remoteEntry] of Object.entries(remote.entries)) {
      const local = this._entries.get(key);
      if (!local) {
        this._entries.set(key, { ...remoteEntry });
        continue;
      }

      const mergedSetTs = HybridLogicalClock.compare(remoteEntry.timestamp, local.timestamp) > 0
        ? remoteEntry.timestamp : local.timestamp;
      const mergedValue = HybridLogicalClock.compare(remoteEntry.timestamp, local.timestamp) > 0
        ? remoteEntry.value : local.value;

      let mergedRemoveTs = local.removeTimestamp;
      if (remoteEntry.removeTimestamp) {
        if (!mergedRemoveTs || HybridLogicalClock.compare(remoteEntry.removeTimestamp, mergedRemoveTs) > 0) {
          mergedRemoveTs = remoteEntry.removeTimestamp;
        }
      }

      const isRemoved = mergedRemoveTs !== null &&
        HybridLogicalClock.compare(mergedRemoveTs, mergedSetTs) > 0;

      this._entries.set(key, {
        value: mergedValue,
        timestamp: mergedSetTs,
        removed: isRemoved,
        removeTimestamp: mergedRemoveTs,
      });
    }
    this._recomputeActiveCount();
  }

  private _recomputeActiveCount(): void {
    let count = 0;
    for (const entry of this._entries.values()) {
      if (!entry.removed) count++;
    }
    this._activeCount = count;
  }

  state(): LWWMapState<V> {
    const entries: LWWMapState<V>['entries'] = {};
    for (const [key, entry] of this._entries) {
      entries[key] = { ...entry };
    }
    return { type: 'lww-map', entries };
  }

  delta(since: LWWMapState<V>): LWWMapState<V> {
    const entries: LWWMapState<V>['entries'] = {};
    for (const [key, entry] of this._entries) {
      const sinceEntry = since.entries[key];
      if (!sinceEntry || HybridLogicalClock.compare(entry.timestamp, sinceEntry.timestamp) > 0) {
        entries[key] = { ...entry };
      }
    }
    return { type: 'lww-map', entries };
  }

  compact(): number {
    let removed = 0;
    for (const [key, entry] of this._entries) {
      if (entry.removed) {
        this._entries.delete(key);
        removed++;
      }
    }
    return removed;
  }

  clone(): LWWMap<V> {
    const cloned = new LWWMap<V>(this._nodeId);
    for (const [key, entry] of this._entries) {
      cloned._entries.set(key, { ...entry });
    }
    cloned._activeCount = this._activeCount;
    return cloned;
  }

  totalEntries(): number {
    return this._entries.size;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}