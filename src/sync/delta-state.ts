import { NodeId, CRDTState } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface DeltaBatch {
  sourceNode: NodeId;
  sequenceStart: number;
  sequenceEnd: number;
  deltas: CRDTState[];
  vectorClock: Record<string, number>;
  timestamp: number;
}

export interface DeltaBufferStats {
  totalDeltas: number;
  pendingDeltas: number;
  acknowledgedDeltas: number;
  bufferSizeBytes: number;
}

export class DeltaStateManager {
  private _nodeId: NodeId;
  private _buffer: Array<{ delta: CRDTState; seq: number; timestamp: number }>;
  private _sequence: number;
  private _peerAcks: Map<NodeId, number>;
  private _clock: VectorClock;
  private _maxBufferSize: number;
  private _totalProcessed: number;
  private _bufferSizeBytes: number;

  constructor(nodeId: NodeId, maxBufferSize = 10000) {
    this._nodeId = nodeId;
    this._buffer = [];
    this._sequence = 0;
    this._peerAcks = new Map();
    this._clock = new VectorClock(nodeId);
    this._maxBufferSize = maxBufferSize;
    this._totalProcessed = 0;
    this._bufferSizeBytes = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get sequence(): number {
    return this._sequence;
  }

  recordDelta(delta: CRDTState): number {
    this._sequence++;
    this._clock.increment();
    const entryBytes = JSON.stringify(delta).length + 32;
    this._buffer.push({
      delta,
      seq: this._sequence,
      timestamp: Date.now(),
    });
    this._bufferSizeBytes += entryBytes;
    if (this._buffer.length > this._maxBufferSize) {
      const removed = this._buffer.splice(0, this._buffer.length - this._maxBufferSize);
      for (const r of removed) {
        this._bufferSizeBytes -= (JSON.stringify(r.delta).length + 32);
      }
    }
    this._totalProcessed++;
    return this._sequence;
  }

  getDeltasSince(seq: number): CRDTState[] {
    return this._buffer
      .filter(entry => entry.seq > seq)
      .map(entry => entry.delta);
  }

  prepareBatch(peer: NodeId, maxSize = 100): DeltaBatch | null {
    const lastAck = this._peerAcks.get(peer) ?? 0;
    const pending = this._buffer.filter(entry => entry.seq > lastAck);
    if (pending.length === 0) return null;
    const batch = pending.slice(0, maxSize);
    return {
      sourceNode: this._nodeId,
      sequenceStart: batch[0].seq,
      sequenceEnd: batch[batch.length - 1].seq,
      deltas: batch.map(b => b.delta),
      vectorClock: this._clock.state().entries,
      timestamp: Date.now(),
    };
  }

  acknowledge(peer: NodeId, upToSequence: number): void {
    const current = this._peerAcks.get(peer) ?? 0;
    if (upToSequence > current) {
      this._peerAcks.set(peer, upToSequence);
    }
  }

  receiveBatch(batch: DeltaBatch, applyFn: (delta: CRDTState) => void): number {
    let applied = 0;
    for (const delta of batch.deltas) {
      applyFn(delta);
      applied++;
    }
    this._clock.mergeInPlace(
      VectorClock.fromState(this._nodeId, { entries: batch.vectorClock })
    );
    this._totalProcessed += applied;
    return applied;
  }

  pendingCountFor(peer: NodeId): number {
    const lastAck = this._peerAcks.get(peer) ?? 0;
    if (this._buffer.length === 0) return 0;
    let lo = 0, hi = this._buffer.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this._buffer[mid].seq > lastAck) hi = mid;
      else lo = mid + 1;
    }
    return this._buffer.length - lo;
  }

  isFullySynced(peer: NodeId): boolean {
    return this.pendingCountFor(peer) === 0;
  }

  peerAck(peer: NodeId): number {
    return this._peerAcks.get(peer) ?? 0;
  }

  peers(): NodeId[] {
    return [...this._peerAcks.keys()];
  }

  stats(): DeltaBufferStats {
    let minAck = 0;
    if (this._peerAcks.size > 0) {
      minAck = Infinity;
      for (const ack of this._peerAcks.values()) {
        if (ack < minAck) minAck = ack;
      }
    }
    let pending = 0;
    for (let i = this._buffer.length - 1; i >= 0; i--) {
      if (this._buffer[i].seq > minAck) pending++;
      else break;
    }
    return {
      totalDeltas: this._totalProcessed,
      pendingDeltas: pending,
      acknowledgedDeltas: this._totalProcessed - this._buffer.length,
      bufferSizeBytes: this._bufferSizeBytes,
    };
  }

  gc(): number {
    if (this._peerAcks.size === 0) return 0;
    let minAck = Infinity;
    for (const ack of this._peerAcks.values()) {
      if (ack < minAck) minAck = ack;
    }
    const before = this._buffer.length;
    const kept: typeof this._buffer = [];
    for (const entry of this._buffer) {
      if (entry.seq > minAck) {
        kept.push(entry);
      } else {
        this._bufferSizeBytes -= (JSON.stringify(entry.delta).length + 32);
      }
    }
    this._buffer = kept;
    return before - this._buffer.length;
  }

  vectorClock(): VectorClock {
    return this._clock.clone();
  }

  reset(): void {
    this._buffer = [];
    this._sequence = 0;
    this._peerAcks.clear();
    this._totalProcessed = 0;
    this._bufferSizeBytes = 0;
  }
}