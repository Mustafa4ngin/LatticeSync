import { NodeId, CRDTState } from './types';

export type CRDTConstructor<T = unknown> = new (nodeId: NodeId, ...args: unknown[]) => T;

export interface CRDTRegistryEntry<T = unknown> {
  type: string;
  constructor: CRDTConstructor<T>;
  description: string;
  category: 'counter' | 'set' | 'register' | 'map' | 'flag' | 'sequence';
}

export class CRDTRegistry {
  private _entries: Map<string, CRDTRegistryEntry>;

  constructor() {
    this._entries = new Map();
  }

  register<T>(entry: CRDTRegistryEntry<T>): void {
    if (this._entries.has(entry.type)) {
      throw new Error(`CRDT type '${entry.type}' is already registered`);
    }
    this._entries.set(entry.type, entry as CRDTRegistryEntry);
  }

  unregister(type: string): boolean {
    return this._entries.delete(type);
  }

  get(type: string): CRDTRegistryEntry | undefined {
    return this._entries.get(type);
  }

  has(type: string): boolean {
    return this._entries.has(type);
  }

  create<T>(type: string, nodeId: NodeId, ...args: unknown[]): T {
    const entry = this._entries.get(type);
    if (!entry) {
      throw new Error(`Unknown CRDT type '${type}'. Registered: ${this.types().join(', ')}`);
    }
    return new entry.constructor(nodeId, ...args) as T;
  }

  types(): string[] {
    return [...this._entries.keys()];
  }

  byCategory(category: CRDTRegistryEntry['category']): CRDTRegistryEntry[] {
    const result: CRDTRegistryEntry[] = [];
    for (const entry of this._entries.values()) {
      if (entry.category === category) result.push(entry);
    }
    return result;
  }

  get size(): number {
    return this._entries.size;
  }

  entries(): CRDTRegistryEntry[] {
    return [...this._entries.values()];
  }
}

export const defaultRegistry = new CRDTRegistry();