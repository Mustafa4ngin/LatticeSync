import { NodeId, CRDTState } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';
import { DeltaStateManager, DeltaBatch } from './delta-state';

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'complete';

export interface PeerState {
  nodeId: NodeId;
  lastSeen: number;
  lastSyncedSeq: number;
  roundTripMs: number;
  status: SyncStatus;
  syncCount: number;
}

export interface SyncRound {
  roundId: number;
  peer: NodeId;
  sentBatches: number;
  receivedBatches: number;
  startTime: number;
  endTime: number | null;
  status: SyncStatus;
}

export interface AntiEntropyConfig {
  maxBatchSize: number;
  maxConcurrentSyncs: number;
  syncIntervalMs: number;
  peerTimeoutMs: number;
  bloomFilterSize: number;
}

export class AntiEntropyProtocol {
  private _nodeId: NodeId;
  private _peers: Map<NodeId, PeerState>;
  private _deltaManager: DeltaStateManager;
  private _config: AntiEntropyConfig;
  private _rounds: SyncRound[];
  private _roundIndex: Map<number, SyncRound>;
  private _roundCounter: number;
  private _maxRounds: number;
  private _clock: VectorClock;
  private _bloomFilter: Uint8Array;
  private _bloomHashCount: number;
  private _activeSyncs: Set<NodeId>;

  constructor(nodeId: NodeId, deltaManager: DeltaStateManager, config?: Partial<AntiEntropyConfig>) {
    this._nodeId = nodeId;
    this._deltaManager = deltaManager;
    this._config = {
      maxBatchSize: config?.maxBatchSize ?? 100,
      maxConcurrentSyncs: config?.maxConcurrentSyncs ?? 3,
      syncIntervalMs: config?.syncIntervalMs ?? 5000,
      peerTimeoutMs: config?.peerTimeoutMs ?? 30000,
      bloomFilterSize: config?.bloomFilterSize ?? 1024,
    };
    this._peers = new Map();
    this._rounds = [];
    this._roundIndex = new Map();
    this._roundCounter = 0;
    this._maxRounds = 1000;
    this._clock = new VectorClock(nodeId);
    this._bloomFilter = new Uint8Array(this._config.bloomFilterSize);
    this._bloomHashCount = 3;
    this._activeSyncs = new Set();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  addPeer(peerId: NodeId): void {
    if (this._peers.has(peerId)) return;
    this._peers.set(peerId, {
      nodeId: peerId,
      lastSeen: 0,
      lastSyncedSeq: 0,
      roundTripMs: 0,
      status: 'idle',
      syncCount: 0,
    });
  }

  removePeer(peerId: NodeId): boolean {
    this._activeSyncs.delete(peerId);
    return this._peers.delete(peerId);
  }

  hasPeer(peerId: NodeId): boolean {
    return this._peers.has(peerId);
  }

  peerCount(): number {
    return this._peers.size;
  }

  getPeer(peerId: NodeId): PeerState | undefined {
    const peer = this._peers.get(peerId);
    return peer ? { ...peer } : undefined;
  }

  allPeers(): PeerState[] {
    return [...this._peers.values()].map(p => ({ ...p }));
  }

  initiateSyncRound(peerId: NodeId): SyncRound | null {
    const peer = this._peers.get(peerId);
    if (!peer) return null;
    if (this._activeSyncs.size >= this._config.maxConcurrentSyncs) return null;
    if (this._activeSyncs.has(peerId)) return null;

    this._roundCounter++;
    this._activeSyncs.add(peerId);
    peer.status = 'syncing';

    const round: SyncRound = {
      roundId: this._roundCounter,
      peer: peerId,
      sentBatches: 0,
      receivedBatches: 0,
      startTime: Date.now(),
      endTime: null,
      status: 'syncing',
    };

    this._rounds.push(round);
    this._roundIndex.set(round.roundId, round);
    if (this._rounds.length > this._maxRounds) {
      const removed = this._rounds.splice(0, this._rounds.length - this._maxRounds);
      for (const r of removed) this._roundIndex.delete(r.roundId);
    }
    return round;
  }

  prepareSyncBatch(peerId: NodeId): DeltaBatch | null {
    return this._deltaManager.prepareBatch(peerId, this._config.maxBatchSize);
  }

  completeSyncRound(roundId: number, success: boolean): void {
    const round = this._roundIndex.get(roundId);
    if (!round) return;

    round.endTime = Date.now();
    round.status = success ? 'complete' : 'error';
    this._activeSyncs.delete(round.peer);

    const peer = this._peers.get(round.peer);
    if (peer) {
      peer.status = success ? 'idle' : 'error';
      peer.lastSeen = Date.now();
      peer.roundTripMs = round.endTime - round.startTime;
      if (success) {
        peer.syncCount++;
        peer.lastSyncedSeq = this._deltaManager.sequence;
        this._deltaManager.acknowledge(round.peer, this._deltaManager.sequence);
      }
    }
  }

  selectSyncTarget(): NodeId | null {
    let best: PeerState | null = null;
    let maxPending = 0;

    for (const peer of this._peers.values()) {
      if (this._activeSyncs.has(peer.nodeId)) continue;
      if (peer.status === 'error') continue;
      const pending = this._deltaManager.pendingCountFor(peer.nodeId);
      if (pending > maxPending) {
        maxPending = pending;
        best = peer;
      }
    }

    return best?.nodeId ?? null;
  }

  bloomAdd(item: string): void {
    const hashes = this._computeHashes(item);
    for (const h of hashes) {
      this._bloomFilter[h % this._bloomFilter.length] = 1;
    }
  }

  bloomMayContain(item: string): boolean {
    const hashes = this._computeHashes(item);
    for (const h of hashes) {
      if (this._bloomFilter[h % this._bloomFilter.length] === 0) return false;
    }
    return true;
  }

  bloomReset(): void {
    this._bloomFilter.fill(0);
  }

  bloomFillRatio(): number {
    let set = 0;
    for (const b of this._bloomFilter) {
      if (b === 1) set++;
    }
    return set / this._bloomFilter.length;
  }

  activeSyncCount(): number {
    return this._activeSyncs.size;
  }

  roundHistory(limit = 10): SyncRound[] {
    return this._rounds.slice(-limit).map(r => ({ ...r }));
  }

  averageRoundTrip(): number {
    const completed = [...this._peers.values()].filter(p => p.syncCount > 0);
    if (completed.length === 0) return 0;
    return completed.reduce((sum, p) => sum + p.roundTripMs, 0) / completed.length;
  }

  stalePeers(timeoutMs?: number): NodeId[] {
    const timeout = timeoutMs ?? this._config.peerTimeoutMs;
    const now = Date.now();
    const result: NodeId[] = [];
    for (const peer of this._peers.values()) {
      if (peer.lastSeen > 0 && now - peer.lastSeen > timeout) {
        result.push(peer.nodeId);
      }
    }
    return result;
  }

  config(): AntiEntropyConfig {
    return { ...this._config };
  }

  private _computeHashes(item: string): number[] {
    const hashes: number[] = [];
    for (let i = 0; i < this._bloomHashCount; i++) {
      let hash = i * 0x9e3779b9;
      for (let j = 0; j < item.length; j++) {
        hash = ((hash << 5) + hash + item.charCodeAt(j)) >>> 0;
      }
      hashes.push(hash);
    }
    return hashes;
  }
}