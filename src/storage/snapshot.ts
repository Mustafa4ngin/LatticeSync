import { NodeId, CRDTState } from '../core/types';
import { SerializationError, StorageError } from '../core/errors';

export interface SnapshotMetadata {
  id: string;
  nodeId: NodeId;
  timestamp: number;
  crdtType: string;
  version: number;
  sizeBytes: number;
  checksum: number;
}

export interface Snapshot {
  metadata: SnapshotMetadata;
  data: CRDTState;
}

export class SnapshotManager {
  private _nodeId: NodeId;
  private _snapshots: Map<string, Snapshot>;
  private _snapshotCounter: number;
  private _maxSnapshots: number;
  private _totalSnapshotBytes: number;

  constructor(nodeId: NodeId, maxSnapshots = 100) {
    this._nodeId = nodeId;
    this._snapshots = new Map();
    this._snapshotCounter = 0;
    this._maxSnapshots = maxSnapshots;
    this._totalSnapshotBytes = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get count(): number {
    return this._snapshots.size;
  }

  create(crdtType: string, state: CRDTState): SnapshotMetadata {
    this._snapshotCounter++;
    const serialized = JSON.stringify(state);
    const sizeBytes = serialized.length;
    const checksum = this._computeChecksum(serialized);

    const id = `snap-${this._nodeId}-${this._snapshotCounter}-${Date.now().toString(36)}`;
    const metadata: SnapshotMetadata = {
      id,
      nodeId: this._nodeId,
      timestamp: Date.now(),
      crdtType,
      version: this._snapshotCounter,
      sizeBytes,
      checksum,
    };

    this._snapshots.set(id, { metadata, data: state });
    this._totalSnapshotBytes += sizeBytes;

    this._enforceLimit();
    return metadata;
  }

  get(id: string): Snapshot | undefined {
    return this._snapshots.get(id);
  }

  getLatest(crdtType?: string): Snapshot | undefined {
    let latest: Snapshot | undefined;
    for (const snap of this._snapshots.values()) {
      if (crdtType && snap.metadata.crdtType !== crdtType) continue;
      if (!latest || snap.metadata.version > latest.metadata.version) {
        latest = snap;
      }
    }
    return latest;
  }

  list(crdtType?: string): SnapshotMetadata[] {
    const result: SnapshotMetadata[] = [];
    for (const snap of this._snapshots.values()) {
      if (crdtType && snap.metadata.crdtType !== crdtType) continue;
      result.push(snap.metadata);
    }
    return result.sort((a, b) => a.timestamp - b.timestamp);
  }

  delete(id: string): boolean {
    const snap = this._snapshots.get(id);
    if (!snap) return false;
    this._totalSnapshotBytes -= snap.metadata.sizeBytes;
    return this._snapshots.delete(id);
  }

  verify(id: string): boolean {
    const snap = this._snapshots.get(id);
    if (!snap) return false;
    const serialized = JSON.stringify(snap.data);
    return this._computeChecksum(serialized) === snap.metadata.checksum;
  }

  restore(id: string): CRDTState {
    const snap = this._snapshots.get(id);
    if (!snap) {
      throw new StorageError('restore', `Snapshot ${id} not found`);
    }
    if (!this.verify(id)) {
      throw new SerializationError(snap.metadata.crdtType, 'Checksum verification failed');
    }
    return JSON.parse(JSON.stringify(snap.data));
  }

  serialize(id: string): string {
    const snap = this._snapshots.get(id);
    if (!snap) {
      throw new StorageError('serialize', `Snapshot ${id} not found`);
    }
    return JSON.stringify(snap);
  }

  deserializeAndStore(serialized: string): SnapshotMetadata {
    try {
      const snap: Snapshot = JSON.parse(serialized);
      this._snapshots.set(snap.metadata.id, snap);
      this._totalSnapshotBytes += snap.metadata.sizeBytes;
      this._enforceLimit();
      return snap.metadata;
    } catch {
      throw new SerializationError('snapshot', 'Failed to deserialize snapshot');
    }
  }

  totalSize(): number {
    return this._totalSnapshotBytes;
  }

  prune(keepCount: number): number {
    const sorted = [...this._snapshots.entries()].sort(
      (a, b) => a[1].metadata.timestamp - b[1].metadata.timestamp
    );
    let removed = 0;
    while (sorted.length > keepCount) {
      const [id, snap] = sorted.shift()!;
      this._snapshots.delete(id);
      this._totalSnapshotBytes -= snap.metadata.sizeBytes;
      removed++;
    }
    return removed;
  }

  clear(): void {
    this._snapshots.clear();
    this._totalSnapshotBytes = 0;
  }

  private _enforceLimit(): void {
    while (this._snapshots.size > this._maxSnapshots) {
      let oldest: string | undefined;
      let oldestTs = Infinity;
      for (const [id, snap] of this._snapshots) {
        if (snap.metadata.timestamp < oldestTs) {
          oldestTs = snap.metadata.timestamp;
          oldest = id;
        }
      }
      if (oldest) this.delete(oldest);
    }
  }

  private _computeChecksum(data: string): number {
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      hash = ((hash << 5) - hash + char) | 0;
    }
    return hash >>> 0;
  }
}