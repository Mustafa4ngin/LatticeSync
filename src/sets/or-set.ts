import { NodeId, CRDTState, generateId } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface ORSetEntry<T> {
  value: T;
  tag: string;
  addedBy: NodeId;
}

export interface ORSetState<T = string> extends CRDTState {
  type: 'or-set';
  entries: Array<{ value: T; tag: string; addedBy: string }>;
  tombstones: string[];
  vectorClock: Record<string, number>;
}

export class ORSet<T = string> {
  private _nodeId: NodeId;
  private _entries: Map<string, ORSetEntry<T>>;
  private _tombstones: Set<string>;
  private _clock: VectorClock;
  private _tagCounter: number;
  private _valueIndex: Map<string, Set<string>>;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._entries = new Map();
    this._tombstones = new Set();
    this._clock = new VectorClock(nodeId);
    this._tagCounter = 0;
    this._valueIndex = new Map();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._valueIndex.size;
  }

  private _generateTag(): string {
    this._tagCounter++;
    return `${this._nodeId}:${this._tagCounter}:${generateId().slice(0, 6)}`;
  }

  add(value: T): string {
    const tag = this._generateTag();
    const vk = this._valueKey(value);
    this._entries.set(tag, { value, tag, addedBy: this._nodeId });
    if (!this._valueIndex.has(vk)) this._valueIndex.set(vk, new Set());
    this._valueIndex.get(vk)!.add(tag);
    this._clock.increment();
    return tag;
  }

  remove(value: T): number {
    const vk = this._valueKey(value);
    const tagSet = this._valueIndex.get(vk);
    if (!tagSet || tagSet.size === 0) return 0;
    const count = tagSet.size;
    for (const tag of tagSet) {
      this._entries.delete(tag);
      this._tombstones.add(tag);
    }
    this._valueIndex.delete(vk);
    this._clock.increment();
    return count;
  }

  has(value: T): boolean {
    const vk = this._valueKey(value);
    const tagSet = this._valueIndex.get(vk);
    return !!tagSet && tagSet.size > 0;
  }

  elements(): T[] {
    const result: T[] = [];
    for (const [vk, tagSet] of this._valueIndex) {
      if (tagSet.size > 0) {
        const firstTag = tagSet.values().next().value!;
        result.push(this._entries.get(firstTag)!.value);
      }
    }
    return result;
  }

  tags(value: T): string[] {
    const vk = this._valueKey(value);
    const tagSet = this._valueIndex.get(vk);
    return tagSet ? [...tagSet] : [];
  }

  tagCount(): number {
    return this._entries.size;
  }

  tombstoneCount(): number {
    return this._tombstones.size;
  }

  merge(remote: ORSetState<T>): void {
    for (const tombstone of remote.tombstones) {
      this._tombstones.add(tombstone);
      const existing = this._entries.get(tombstone);
      if (existing) {
        this._entries.delete(tombstone);
        const vk = this._valueKey(existing.value);
        const tagSet = this._valueIndex.get(vk);
        if (tagSet) {
          tagSet.delete(tombstone);
          if (tagSet.size === 0) this._valueIndex.delete(vk);
        }
      }
    }
    for (const entry of remote.entries) {
      if (!this._tombstones.has(entry.tag)) {
        this._entries.set(entry.tag, {
          value: entry.value,
          tag: entry.tag,
          addedBy: entry.addedBy,
        });
        const vk = this._valueKey(entry.value);
        if (!this._valueIndex.has(vk)) this._valueIndex.set(vk, new Set());
        this._valueIndex.get(vk)!.add(entry.tag);
      }
    }
    const remoteClock = VectorClock.fromState(this._nodeId, {
      entries: remote.vectorClock,
    });
    this._clock.mergeInPlace(remoteClock);
  }

  state(): ORSetState<T> {
    const entries: Array<{ value: T; tag: string; addedBy: string }> = [];
    for (const entry of this._entries.values()) {
      entries.push({ value: entry.value, tag: entry.tag, addedBy: entry.addedBy });
    }
    const clockState = this._clock.state();
    return {
      type: 'or-set',
      entries,
      tombstones: [...this._tombstones],
      vectorClock: clockState.entries,
    };
  }

  delta(since: ORSetState<T>): ORSetState<T> {
    const sinceTagSet = new Set(since.entries.map(e => e.tag));
    const sinceTombstoneSet = new Set(since.tombstones);
    const newEntries: Array<{ value: T; tag: string; addedBy: string }> = [];
    for (const entry of this._entries.values()) {
      if (!sinceTagSet.has(entry.tag)) {
        newEntries.push({ value: entry.value, tag: entry.tag, addedBy: entry.addedBy });
      }
    }
    const newTombstones: string[] = [];
    for (const ts of this._tombstones) {
      if (!sinceTombstoneSet.has(ts)) newTombstones.push(ts);
    }
    const clockDelta = this._clock.delta(
      VectorClock.fromState(this._nodeId, { entries: since.vectorClock })
    );
    const vcEntries: Record<string, number> = {};
    for (const [k, v] of clockDelta) vcEntries[k] = v;
    return {
      type: 'or-set',
      entries: newEntries,
      tombstones: newTombstones,
      vectorClock: vcEntries,
    };
  }

  compact(preserveRecentTombstones = 0): number {
    if (preserveRecentTombstones <= 0) {
      const count = this._tombstones.size;
      this._tombstones.clear();
      return count;
    }
    const tombstoneArray = [...this._tombstones];
    const toRemove = tombstoneArray.slice(0, Math.max(0, tombstoneArray.length - preserveRecentTombstones));
    for (const ts of toRemove) this._tombstones.delete(ts);
    return toRemove.length;
  }

  clone(): ORSet<T> {
    const cloned = new ORSet<T>(this._nodeId);
    cloned._entries = new Map(this._entries);
    cloned._tombstones = new Set(this._tombstones);
    cloned._clock = this._clock.clone();
    cloned._tagCounter = this._tagCounter;
    cloned._valueIndex = new Map();
    for (const [vk, tags] of this._valueIndex) {
      cloned._valueIndex.set(vk, new Set(tags));
    }
    return cloned;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  private _valueEquals(a: T, b: T): boolean {
    if (typeof a === 'object' && typeof b === 'object') {
      return JSON.stringify(a) === JSON.stringify(b);
    }
    return a === b;
  }

  private _valueKey(value: T): string {
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }
}