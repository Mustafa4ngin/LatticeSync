export interface StorageMetrics {
  totalSnapshots: number;
  totalWalEntries: number;
  totalCompactions: number;
  bytesInSnapshots: number;
  bytesInWal: number;
  tombstoneCount: number;
  lastCompactionTime: number;
  lastSnapshotTime: number;
}

export class MetricsCollector {
  private _metrics: StorageMetrics;

  constructor() {
    this._metrics = {
      totalSnapshots: 0,
      totalWalEntries: 0,
      totalCompactions: 0,
      bytesInSnapshots: 0,
      bytesInWal: 0,
      tombstoneCount: 0,
      lastCompactionTime: 0,
      lastSnapshotTime: 0,
    };
  }

  recordSnapshot(bytes: number): void {
    this._metrics.totalSnapshots++;
    this._metrics.bytesInSnapshots += bytes;
    this._metrics.lastSnapshotTime = Date.now();
  }

  recordWalEntry(bytes: number): void {
    this._metrics.totalWalEntries++;
    this._metrics.bytesInWal += bytes;
  }

  recordCompaction(tombstonesRemoved: number): void {
    this._metrics.totalCompactions++;
    this._metrics.tombstoneCount -= tombstonesRemoved;
    this._metrics.lastCompactionTime = Date.now();
  }

  recordTombstone(): void {
    this._metrics.tombstoneCount++;
  }

  get(): StorageMetrics {
    return { ...this._metrics };
  }

  reset(): void {
    this._metrics = {
      totalSnapshots: 0,
      totalWalEntries: 0,
      totalCompactions: 0,
      bytesInSnapshots: 0,
      bytesInWal: 0,
      tombstoneCount: 0,
      lastCompactionTime: 0,
      lastSnapshotTime: 0,
    };
  }
}