import { NodeId } from '../core/types';
import { CompactionError } from '../core/errors';
import { VectorClock } from '../clocks/vector-clock';

export interface CompactionPolicy {
  maxTombstoneAge: number;
  maxTombstoneRatio: number;
  minEntriesBeforeCompact: number;
  preserveLastN: number;
}

export interface CompactionStats {
  tombstonesRemoved: number;
  entriesCompacted: number;
  bytesRecovered: number;
  durationMs: number;
  compactionRuns: number;
}

export interface StabilityWindow {
  nodeId: NodeId;
  stableVersion: Map<NodeId, number>;
  unstableEntries: number;
}

export class CompactionManager {
  private _nodeId: NodeId;
  private _policy: CompactionPolicy;
  private _stats: CompactionStats;
  private _stableVersions: Map<NodeId, VectorClock>;
  private _globalStableCut: VectorClock;
  private _compactionRuns: number;
  private _tombstoneRegistry: Map<string, { addedAt: number; key: string }>;
  private _entryCount: number;

  constructor(nodeId: NodeId, policy?: Partial<CompactionPolicy>) {
    this._nodeId = nodeId;
    this._policy = {
      maxTombstoneAge: policy?.maxTombstoneAge ?? 3600000,
      maxTombstoneRatio: policy?.maxTombstoneRatio ?? 0.3,
      minEntriesBeforeCompact: policy?.minEntriesBeforeCompact ?? 100,
      preserveLastN: policy?.preserveLastN ?? 10,
    };
    this._stats = {
      tombstonesRemoved: 0,
      entriesCompacted: 0,
      bytesRecovered: 0,
      durationMs: 0,
      compactionRuns: 0,
    };
    this._stableVersions = new Map();
    this._globalStableCut = new VectorClock(nodeId);
    this._compactionRuns = 0;
    this._tombstoneRegistry = new Map();
    this._entryCount = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  registerTombstone(key: string, id: string): void {
    this._tombstoneRegistry.set(id, { addedAt: Date.now(), key });
  }

  tombstoneCount(): number {
    return this._tombstoneRegistry.size;
  }

  updateEntryCount(count: number): void {
    this._entryCount = count;
  }

  tombstoneRatio(): number {
    if (this._entryCount === 0) return 0;
    return this._tombstoneRegistry.size / this._entryCount;
  }

  needsCompaction(): boolean {
    if (this._entryCount < this._policy.minEntriesBeforeCompact) return false;
    if (this.tombstoneRatio() > this._policy.maxTombstoneRatio) return true;
    return this._hasExpiredTombstones();
  }

  compact(): CompactionStats {
    const startTime = Date.now();
    this._compactionRuns++;

    const expiredTombstones = this._findExpiredTombstones();
    let bytesRecovered = 0;

    for (const [id] of expiredTombstones) {
      bytesRecovered += id.length * 2;
      this._tombstoneRegistry.delete(id);
    }

    const removed = expiredTombstones.length;
    const duration = Date.now() - startTime;

    this._stats.tombstonesRemoved += removed;
    this._stats.entriesCompacted += removed;
    this._stats.bytesRecovered += bytesRecovered;
    this._stats.durationMs += duration;
    this._stats.compactionRuns++;

    return {
      tombstonesRemoved: removed,
      entriesCompacted: removed,
      bytesRecovered,
      durationMs: duration,
      compactionRuns: this._compactionRuns,
    };
  }

  updatePeerStability(peerId: NodeId, version: VectorClock): void {
    this._stableVersions.set(peerId, version.clone());
    this._recomputeGlobalStableCut();
  }

  globalStableCut(): VectorClock {
    return this._globalStableCut.clone();
  }

  isStable(nodeId: NodeId, version: number): boolean {
    return this._globalStableCut.get(nodeId) >= version;
  }

  stableWindow(): StabilityWindow {
    const unstable = this._tombstoneRegistry.size;
    return {
      nodeId: this._nodeId,
      stableVersion: new Map(Object.entries(this._globalStableCut.state().entries)),
      unstableEntries: unstable,
    };
  }

  stats(): CompactionStats {
    return { ...this._stats };
  }

  policy(): CompactionPolicy {
    return { ...this._policy };
  }

  updatePolicy(update: Partial<CompactionPolicy>): void {
    Object.assign(this._policy, update);
  }

  reset(): void {
    this._tombstoneRegistry.clear();
    this._stableVersions.clear();
    this._globalStableCut = new VectorClock(this._nodeId);
    this._entryCount = 0;
    this._stats = {
      tombstonesRemoved: 0,
      entriesCompacted: 0,
      bytesRecovered: 0,
      durationMs: 0,
      compactionRuns: 0,
    };
  }

  private _hasExpiredTombstones(): boolean {
    const now = Date.now();
    for (const entry of this._tombstoneRegistry.values()) {
      if (now - entry.addedAt > this._policy.maxTombstoneAge) return true;
    }
    return false;
  }

  private _findExpiredTombstones(): Array<[string, { addedAt: number; key: string }]> {
    const now = Date.now();
    const expired: Array<[string, { addedAt: number; key: string }]> = [];
    for (const [id, entry] of this._tombstoneRegistry) {
      if (now - entry.addedAt > this._policy.maxTombstoneAge) {
        expired.push([id, entry]);
      }
    }
    return expired;
  }

  private _recomputeGlobalStableCut(): void {
    if (this._stableVersions.size === 0) return;
    const cut = new Map<NodeId, number>();
    let first = true;
    for (const v of this._stableVersions.values()) {
      if (first) {
        for (const node of v.nodes()) cut.set(node, v.get(node));
        first = false;
      } else {
        for (const [node, val] of cut) {
          const other = v.get(node);
          if (other < val) cut.set(node, other);
        }
        for (const node of v.nodes()) {
          if (!cut.has(node)) cut.set(node, 0);
        }
      }
    }
    this._globalStableCut = new VectorClock(this._nodeId, cut);
  }
}