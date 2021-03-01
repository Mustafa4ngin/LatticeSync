import { NodeId } from '../core/types';

export interface PeerInfo {
  nodeId: NodeId;
  address: string;
  joinedAt: number;
  lastHeartbeat: number;
  metadata: Record<string, string>;
}

export class PeerRegistry {
  private _nodeId: NodeId;
  private _peers: Map<NodeId, PeerInfo>;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._peers = new Map();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._peers.size;
  }

  register(nodeId: NodeId, address: string, metadata?: Record<string, string>): void {
    this._peers.set(nodeId, {
      nodeId,
      address,
      joinedAt: Date.now(),
      lastHeartbeat: Date.now(),
      metadata: metadata ?? {},
    });
  }

  unregister(nodeId: NodeId): boolean {
    return this._peers.delete(nodeId);
  }

  get(nodeId: NodeId): PeerInfo | undefined {
    return this._peers.get(nodeId);
  }

  has(nodeId: NodeId): boolean {
    return this._peers.has(nodeId);
  }

  all(): PeerInfo[] {
    return [...this._peers.values()];
  }

  heartbeat(nodeId: NodeId): boolean {
    const peer = this._peers.get(nodeId);
    if (!peer) return false;
    peer.lastHeartbeat = Date.now();
    return true;
  }

  stale(timeoutMs: number): PeerInfo[] {
    const now = Date.now();
    return [...this._peers.values()].filter(p => now - p.lastHeartbeat > timeoutMs);
  }

  pruneStale(timeoutMs: number): number {
    const stalePeers = this.stale(timeoutMs);
    for (const p of stalePeers) this._peers.delete(p.nodeId);
    return stalePeers.length;
  }

  clear(): void {
    this._peers.clear();
  }
}