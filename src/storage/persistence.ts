import { CRDTState } from '../core/types';
import { hashData } from '../merkle/hash';

export interface PersistenceAdapter {
  save(key: string, data: string): void;
  load(key: string): string | null;
  delete(key: string): boolean;
  keys(): string[];
  clear(): void;
}

export class MemoryPersistenceAdapter implements PersistenceAdapter {
  private _store: Map<string, string>;

  constructor() {
    this._store = new Map();
  }

  save(key: string, data: string): void {
    this._store.set(key, data);
  }

  load(key: string): string | null {
    return this._store.get(key) ?? null;
  }

  delete(key: string): boolean {
    return this._store.delete(key);
  }

  keys(): string[] {
    return [...this._store.keys()];
  }

  clear(): void {
    this._store.clear();
  }

  get size(): number {
    return this._store.size;
  }

  totalBytes(): number {
    let total = 0;
    for (const [k, v] of this._store) {
      total += k.length * 2 + v.length * 2;
    }
    return total;
  }
}

export interface StateEnvelope {
  version: number;
  type: string;
  nodeId: string;
  timestamp: number;
  checksum: string;
  payload: CRDTState;
}

export class StatePersistence {
  private _adapter: PersistenceAdapter;
  private _version: number;

  constructor(adapter: PersistenceAdapter) {
    this._adapter = adapter;
    this._version = 1;
  }

  save(key: string, type: string, nodeId: string, state: CRDTState): void {
    const envelope: StateEnvelope = {
      version: this._version,
      type,
      nodeId,
      timestamp: Date.now(),
      checksum: hashData(state),
      payload: state,
    };
    this._adapter.save(key, JSON.stringify(envelope));
  }

  load(key: string): StateEnvelope | null {
    const raw = this._adapter.load(key);
    if (!raw) return null;
    const envelope: StateEnvelope = JSON.parse(raw);
    const actualChecksum = hashData(envelope.payload);
    if (actualChecksum !== envelope.checksum) {
      throw new Error(`Integrity check failed for key '${key}'`);
    }
    return envelope;
  }

  delete(key: string): boolean {
    return this._adapter.delete(key);
  }

  keys(): string[] {
    return this._adapter.keys();
  }

  has(key: string): boolean {
    return this._adapter.load(key) !== null;
  }

  clear(): void {
    this._adapter.clear();
  }
}