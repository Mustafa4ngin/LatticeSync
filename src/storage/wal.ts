import { NodeId, CRDTState, OperationType } from '../core/types';
import { StorageError } from '../core/errors';

export interface WALEntry {
  lsn: number;
  nodeId: NodeId;
  timestamp: number;
  operation: OperationType;
  crdtType: string;
  key?: string;
  before?: unknown;
  after?: unknown;
  checksum: number;
}

export interface WALConfig {
  maxEntries: number;
  flushThreshold: number;
  compactRatio: number;
}

export class WriteAheadLog {
  private _nodeId: NodeId;
  private _entries: WALEntry[];
  private _lsn: number;
  private _flushedLsn: number;
  private _config: WALConfig;
  private _dirty: boolean;
  private _checkpointLsn: number;
  private _totalBytesWritten: number;
  private _lsnIndex: Map<number, WALEntry>;
  private _keyIndex: Map<string, WALEntry[]>;
  private _typeIndex: Map<string, WALEntry[]>;

  constructor(nodeId: NodeId, config?: Partial<WALConfig>) {
    this._nodeId = nodeId;
    this._entries = [];
    this._lsn = 0;
    this._flushedLsn = 0;
    this._checkpointLsn = 0;
    this._dirty = false;
    this._totalBytesWritten = 0;
    this._lsnIndex = new Map();
    this._keyIndex = new Map();
    this._typeIndex = new Map();
    this._config = {
      maxEntries: config?.maxEntries ?? 100000,
      flushThreshold: config?.flushThreshold ?? 100,
      compactRatio: config?.compactRatio ?? 0.5,
    };
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get currentLsn(): number {
    return this._lsn;
  }

  get flushedLsn(): number {
    return this._flushedLsn;
  }

  get length(): number {
    return this._entries.length;
  }

  get isDirty(): boolean {
    return this._dirty;
  }

  append(
    operation: OperationType,
    crdtType: string,
    options?: { key?: string; before?: unknown; after?: unknown }
  ): WALEntry {
    this._lsn++;
    const serialized = JSON.stringify({
      op: operation,
      type: crdtType,
      key: options?.key,
      after: options?.after,
    });
    const entry: WALEntry = {
      lsn: this._lsn,
      nodeId: this._nodeId,
      timestamp: Date.now(),
      operation,
      crdtType,
      key: options?.key,
      before: options?.before,
      after: options?.after,
      checksum: this._computeChecksum(serialized),
    };

    this._entries.push(entry);
    this._dirty = true;
    this._totalBytesWritten += serialized.length;
    this._lsnIndex.set(entry.lsn, entry);
    if (entry.key) {
      if (!this._keyIndex.has(entry.key)) this._keyIndex.set(entry.key, []);
      this._keyIndex.get(entry.key)!.push(entry);
    }
    if (!this._typeIndex.has(entry.crdtType)) this._typeIndex.set(entry.crdtType, []);
    this._typeIndex.get(entry.crdtType)!.push(entry);

    if (this._entries.length > this._config.maxEntries) {
      const removed = this._entries.splice(0, this._entries.length - this._config.maxEntries);
      for (const r of removed) {
        this._lsnIndex.delete(r.lsn);
      }
    }

    return entry;
  }

  flush(): number {
    const unflushed = this._entries.filter(e => e.lsn > this._flushedLsn);
    this._flushedLsn = this._lsn;
    this._dirty = false;
    return unflushed.length;
  }

  needsFlush(): boolean {
    return this._lsn - this._flushedLsn >= this._config.flushThreshold;
  }

  checkpoint(): number {
    this._checkpointLsn = this._flushedLsn;
    return this._checkpointLsn;
  }

  entriesSince(lsn: number): WALEntry[] {
    if (this._entries.length === 0) return [];
    let lo = 0, hi = this._entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this._entries[mid].lsn > lsn) hi = mid;
      else lo = mid + 1;
    }
    return this._entries.slice(lo);
  }

  entriesForKey(key: string): WALEntry[] {
    return this._keyIndex.get(key) ?? [];
  }

  entriesForType(crdtType: string): WALEntry[] {
    return this._typeIndex.get(crdtType) ?? [];
  }

  getEntry(lsn: number): WALEntry | undefined {
    return this._lsnIndex.get(lsn);
  }

  replay(fromLsn: number, handler: (entry: WALEntry) => void): number {
    const toReplay = this.entriesSince(fromLsn);
    for (const entry of toReplay) {
      if (!this._verifyEntry(entry)) {
        throw new StorageError('replay', `Corrupted WAL entry at LSN ${entry.lsn}`);
      }
      handler(entry);
    }
    return toReplay.length;
  }

  truncate(upToLsn: number): number {
    const before = this._entries.length;
    this._entries = this._entries.filter(e => e.lsn > upToLsn);
    return before - this._entries.length;
  }

  compact(): number {
    const threshold = Math.floor(this._entries.length * this._config.compactRatio);
    if (threshold <= 0) return 0;
    const removed = this._entries.splice(0, threshold);
    return removed.length;
  }

  totalBytesWritten(): number {
    return this._totalBytesWritten;
  }

  pendingFlushCount(): number {
    if (this._entries.length === 0) return 0;
    let lo = 0, hi = this._entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this._entries[mid].lsn > this._flushedLsn) hi = mid;
      else lo = mid + 1;
    }
    return this._entries.length - lo;
  }

  lastEntry(): WALEntry | undefined {
    return this._entries.length > 0 ? this._entries[this._entries.length - 1] : undefined;
  }

  clear(): void {
    this._entries = [];
    this._lsn = 0;
    this._flushedLsn = 0;
    this._checkpointLsn = 0;
    this._dirty = false;
    this._lsnIndex.clear();
    this._keyIndex.clear();
    this._typeIndex.clear();
  }

  serialize(): string {
    return JSON.stringify({
      nodeId: this._nodeId,
      lsn: this._lsn,
      flushedLsn: this._flushedLsn,
      entries: this._entries,
    });
  }

  private _verifyEntry(entry: WALEntry): boolean {
    const serialized = JSON.stringify({
      op: entry.operation,
      type: entry.crdtType,
      key: entry.key,
      after: entry.after,
    });
    return this._computeChecksum(serialized) === entry.checksum;
  }

  private _computeChecksum(data: string): number {
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      hash = ((hash << 5) - hash + data.charCodeAt(i)) | 0;
    }
    return hash >>> 0;
  }
}