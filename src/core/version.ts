import { NodeId } from './types';

export interface VersionStamp {
  readonly nodeId: NodeId;
  readonly counter: number;
  readonly wallClock: number;
}

export function createVersionStamp(nodeId: NodeId): VersionStamp {
  return { nodeId, counter: 0, wallClock: Date.now() };
}

export function incrementVersion(stamp: VersionStamp): VersionStamp {
  return {
    nodeId: stamp.nodeId,
    counter: stamp.counter + 1,
    wallClock: Date.now(),
  };
}

export function compareVersions(a: VersionStamp, b: VersionStamp): number {
  if (a.counter !== b.counter) return a.counter - b.counter;
  if (a.wallClock !== b.wallClock) return a.wallClock - b.wallClock;
  return a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0;
}

export class VersionVector {
  private entries: Map<NodeId, number>;

  constructor(entries?: Map<NodeId, number>) {
    this.entries = new Map(entries ?? []);
  }

  get(nodeId: NodeId): number {
    return this.entries.get(nodeId) ?? 0;
  }

  increment(nodeId: NodeId): number {
    const next = this.get(nodeId) + 1;
    this.entries.set(nodeId, next);
    return next;
  }

  merge(other: VersionVector): void {
    for (const [node, version] of other.entries) {
      this.entries.set(node, Math.max(this.get(node), version));
    }
  }

  dominates(other: VersionVector): boolean {
    for (const [node, version] of other.entries) {
      if (this.get(node) < version) return false;
    }
    return true;
  }

  equals(other: VersionVector): boolean {
    const allNodes = new Set([...this.entries.keys(), ...other.entries.keys()]);
    for (const node of allNodes) {
      if (this.get(node) !== other.get(node)) return false;
    }
    return true;
  }

  concurrent(other: VersionVector): boolean {
    return !this.dominates(other) && !other.dominates(this);
  }

  descends(other: VersionVector): boolean {
    let hasStrictlyGreater = false;
    const allNodes = new Set([...this.entries.keys(), ...other.entries.keys()]);
    for (const node of allNodes) {
      const a = this.get(node);
      const b = other.get(node);
      if (a < b) return false;
      if (a > b) hasStrictlyGreater = true;
    }
    return hasStrictlyGreater;
  }

  toMap(): Map<NodeId, number> {
    return new Map(this.entries);
  }

  clone(): VersionVector {
    return new VersionVector(new Map(this.entries));
  }

  nodes(): NodeId[] {
    return [...this.entries.keys()];
  }

  sum(): number {
    let total = 0;
    for (const v of this.entries.values()) total += v;
    return total;
  }
}