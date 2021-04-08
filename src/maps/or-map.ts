import { NodeId, CRDTState, generateId } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface ORMapEntry<V> {
  value: V;
  tag: string;
  addedBy: NodeId;
}

export interface ORMapState<V = unknown> extends CRDTState {
  type: 'or-map';
  entries: Record<string, Array<{ value: V; tag: string; addedBy: string }>>;
  tombstones: Record<string, string[]>;
  vectorClock: Record<string, number>;
}

export class ORMap<V = unknown> {
  private _nodeId: NodeId;
  private _entries: Map<string, Map<string, ORMapEntry<V>>>;
  private _tombstones: Map<string, Set<string>>;
  private _clock: VectorClock;
  private _tagCounter: number;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._entries = new Map();
    this._tombstones = new Map();
    this._clock = new VectorClock(nodeId);
    this._tagCounter = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    let count = 0;
    for (const tags of this._entries.values()) {
      if (tags.size > 0) count++;
    }
    return count;
  }

  private _generateTag(): string {
    this._tagCounter++;
    return `${this._nodeId}:${this._tagCounter}:${generateId().slice(0, 6)}`;
  }

  set(key: string, value: V): string {
    const tag = this._generateTag();
    if (!this._entries.has(key)) {
      this._entries.set(key, new Map());
    }
    const oldTags = this._entries.get(key)!;
    const tagsToRemove = [...oldTags.keys()];
    for (const t of tagsToRemove) {
      oldTags.delete(t);
      if (!this._tombstones.has(key)) this._tombstones.set(key, new Set());
      this._tombstones.get(key)!.add(t);
    }
    oldTags.set(tag, { value, tag, addedBy: this._nodeId });
    this._clock.increment();
    return tag;
  }

  get(key: string): V | undefined {
    const tags = this._entries.get(key);
    if (!tags || tags.size === 0) return undefined;
    let latest: ORMapEntry<V> | undefined;
    for (const entry of tags.values()) {
      latest = entry;
    }
    return latest?.value;
  }

  getAll(key: string): V[] {
    const tags = this._entries.get(key);
    if (!tags) return [];
    return [...tags.values()].map(e => e.value);
  }

  has(key: string): boolean {
    const tags = this._entries.get(key);
    return !!tags && tags.size > 0;
  }

  delete(key: string): number {
    const tags = this._entries.get(key);
    if (!tags || tags.size === 0) return 0;
    const count = tags.size;
    if (!this._tombstones.has(key)) this._tombstones.set(key, new Set());
    const tombstoneSet = this._tombstones.get(key)!;
    for (const tag of tags.keys()) {
      tombstoneSet.add(tag);
    }
    tags.clear();
    this._clock.increment();
    return count;
  }

  keys(): string[] {
    const result: string[] = [];
    for (const [key, tags] of this._entries) {
      if (tags.size > 0) result.push(key);
    }
    return result;
  }

  values(): V[] {
    const result: V[] = [];
    for (const tags of this._entries.values()) {
      for (const entry of tags.values()) {
        result.push(entry.value);
        break;
      }
    }
    return result;
  }

  entries(): Array<[string, V]> {
    const result: Array<[string, V]> = [];
    for (const [key, tags] of this._entries) {
      if (tags.size > 0) {
        const firstEntry = tags.values().next().value;
        if (firstEntry) result.push([key, firstEntry.value]);
      }
    }
    return result;
  }

  merge(remote: ORMapState<V>): void {
    for (const [key, tombstoneList] of Object.entries(remote.tombstones)) {
      if (!this._tombstones.has(key)) this._tombstones.set(key, new Set());
      const localTombstones = this._tombstones.get(key)!;
      for (const tag of tombstoneList) {
        localTombstones.add(tag);
      }
      const localTags = this._entries.get(key);
      if (localTags) {
        for (const tag of tombstoneList) {
          localTags.delete(tag);
        }
      }
    }

    for (const [key, remoteEntries] of Object.entries(remote.entries)) {
      if (!this._entries.has(key)) {
        this._entries.set(key, new Map());
      }
      const localTags = this._entries.get(key)!;
      const keyTombstones = this._tombstones.get(key);
      for (const entry of remoteEntries) {
        if (keyTombstones && keyTombstones.has(entry.tag)) continue;
        localTags.set(entry.tag, {
          value: entry.value,
          tag: entry.tag,
          addedBy: entry.addedBy,
        });
      }
    }

    const remoteClock = VectorClock.fromState(this._nodeId, {
      entries: remote.vectorClock,
    });
    this._clock.mergeInPlace(remoteClock);
  }

  state(): ORMapState<V> {
    const entries: ORMapState<V>['entries'] = {};
    for (const [key, tags] of this._entries) {
      const arr: Array<{ value: V; tag: string; addedBy: string }> = [];
      for (const e of tags.values()) {
        arr.push({ value: e.value, tag: e.tag, addedBy: e.addedBy });
      }
      entries[key] = arr;
    }
    const tombstones: Record<string, string[]> = {};
    for (const [key, tagSet] of this._tombstones) {
      const arr: string[] = [];
      for (const t of tagSet) arr.push(t);
      tombstones[key] = arr;
    }
    return {
      type: 'or-map',
      entries,
      tombstones,
      vectorClock: this._clock.state().entries,
    };
  }

  compact(): number {
    let removed = 0;
    for (const [key, tags] of this._entries) {
      if (tags.size === 0) {
        this._entries.delete(key);
        this._tombstones.delete(key);
        removed++;
      }
    }
    return removed;
  }

  tagCount(): number {
    let total = 0;
    for (const tags of this._entries.values()) {
      total += tags.size;
    }
    return total;
  }

  tombstoneCount(): number {
    let total = 0;
    for (const tags of this._tombstones.values()) {
      total += tags.size;
    }
    return total;
  }

  clone(): ORMap<V> {
    const cloned = new ORMap<V>(this._nodeId);
    for (const [key, tags] of this._entries) {
      cloned._entries.set(key, new Map(tags));
    }
    for (const [key, tags] of this._tombstones) {
      cloned._tombstones.set(key, new Set(tags));
    }
    cloned._clock = this._clock.clone();
    cloned._tagCounter = this._tagCounter;
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }
}