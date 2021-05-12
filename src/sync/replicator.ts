import { NodeId, CRDTState } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';
import { CRDTEventEmitter, CRDTEvent } from '../core/observable';

export interface ReplicaEntry {
  id: string;
  type: string;
  state: () => CRDTState;
  merge: (remote: CRDTState) => void;
  lastModified: number;
}

export interface ReplicationStats {
  totalReplicas: number;
  totalSyncs: number;
  totalConflicts: number;
  lastSyncTime: number;
}

export class Replicator {
  private _nodeId: NodeId;
  private _replicas: Map<string, ReplicaEntry>;
  private _clock: VectorClock;
  private _events: CRDTEventEmitter;
  private _totalSyncs: number;
  private _totalConflicts: number;
  private _lastSyncTime: number;
  private _syncLog: Array<{ replicaId: string; peerId: NodeId; timestamp: number }>;
  private _maxLogSize: number;

  constructor(nodeId: NodeId, maxLogSize = 500) {
    this._nodeId = nodeId;
    this._replicas = new Map();
    this._clock = new VectorClock(nodeId);
    this._events = new CRDTEventEmitter();
    this._totalSyncs = 0;
    this._totalConflicts = 0;
    this._lastSyncTime = 0;
    this._syncLog = [];
    this._maxLogSize = maxLogSize;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._replicas.size;
  }

  register(id: string, type: string, stateFn: () => CRDTState, mergeFn: (remote: CRDTState) => void): void {
    if (this._replicas.has(id)) {
      throw new Error(`Replica '${id}' already registered`);
    }
    this._replicas.set(id, {
      id,
      type,
      state: stateFn,
      merge: mergeFn,
      lastModified: Date.now(),
    });
    this._events.emit({ type: 'change', source: this._nodeId, timestamp: Date.now(), key: id, metadata: { action: 'register' } });
  }

  unregister(id: string): boolean {
    return this._replicas.delete(id);
  }

  has(id: string): boolean {
    return this._replicas.has(id);
  }

  ids(): string[] {
    return [...this._replicas.keys()];
  }

  getState(id: string): CRDTState | undefined {
    const entry = this._replicas.get(id);
    return entry?.state();
  }

  getAllStates(): Record<string, CRDTState> {
    const result: Record<string, CRDTState> = {};
    for (const [id, entry] of this._replicas) {
      result[id] = entry.state();
    }
    return result;
  }

  applyRemote(id: string, remoteState: CRDTState, peerId: NodeId): boolean {
    const entry = this._replicas.get(id);
    if (!entry) return false;

    entry.merge(remoteState);
    entry.lastModified = Date.now();
    this._totalSyncs++;
    this._lastSyncTime = Date.now();
    this._clock.increment();

    this._syncLog.push({ replicaId: id, peerId, timestamp: Date.now() });
    if (this._syncLog.length > this._maxLogSize) {
      this._syncLog.splice(0, this._syncLog.length - this._maxLogSize);
    }

    this._events.emit({ type: 'sync', source: peerId, timestamp: Date.now(), key: id });
    return true;
  }

  prepareSyncPayload(replicaIds?: string[]): Record<string, CRDTState> {
    const ids = replicaIds ?? this.ids();
    const payload: Record<string, CRDTState> = {};
    for (const id of ids) {
      const entry = this._replicas.get(id);
      if (entry) payload[id] = entry.state();
    }
    return payload;
  }

  applyRemoteBatch(batch: Record<string, CRDTState>, peerId: NodeId): number {
    let applied = 0;
    for (const [id, state] of Object.entries(batch)) {
      if (this.applyRemote(id, state, peerId)) applied++;
    }
    return applied;
  }

  syncWith(other: Replicator): number {
    const payload = this.prepareSyncPayload();
    const remotePayload = other.prepareSyncPayload();

    let count = 0;
    count += other.applyRemoteBatch(payload, this._nodeId);
    count += this.applyRemoteBatch(remotePayload, other._nodeId);
    return count;
  }

  on(type: 'change' | 'sync' | 'merge', handler: (event: CRDTEvent) => void): () => void {
    return this._events.on(type, handler);
  }

  recentSyncs(limit = 10): Array<{ replicaId: string; peerId: NodeId; timestamp: number }> {
    return this._syncLog.slice(-limit);
  }

  stats(): ReplicationStats {
    return {
      totalReplicas: this._replicas.size,
      totalSyncs: this._totalSyncs,
      totalConflicts: this._totalConflicts,
      lastSyncTime: this._lastSyncTime,
    };
  }

  vectorClock(): VectorClock {
    return this._clock.clone();
  }

  reset(): void {
    this._replicas.clear();
    this._syncLog = [];
    this._totalSyncs = 0;
    this._totalConflicts = 0;
    this._lastSyncTime = 0;
    this._events.removeAllListeners();
  }
}