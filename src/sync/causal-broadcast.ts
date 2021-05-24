import { NodeId, CRDTState } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface BroadcastMessage {
  id: number;
  sender: NodeId;
  vectorClock: Record<string, number>;
  payload: CRDTState;
  timestamp: number;
}

export interface DeliveryResult {
  delivered: BroadcastMessage[];
  buffered: number;
  totalDelivered: number;
}

export class CausalBroadcast {
  private _nodeId: NodeId;
  private _clock: VectorClock;
  private _pending: BroadcastMessage[];
  private _delivered: Set<string>;
  private _messageCounter: number;
  private _totalDelivered: number;
  private _totalBuffered: number;
  private _deliveryHandler: ((msg: BroadcastMessage) => void) | null;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._clock = new VectorClock(nodeId);
    this._pending = [];
    this._delivered = new Set();
    this._messageCounter = 0;
    this._totalDelivered = 0;
    this._totalBuffered = 0;
    this._deliveryHandler = null;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get pendingCount(): number {
    return this._pending.length;
  }

  get totalDelivered(): number {
    return this._totalDelivered;
  }

  onDeliver(handler: (msg: BroadcastMessage) => void): void {
    this._deliveryHandler = handler;
  }

  broadcast(payload: CRDTState): BroadcastMessage {
    this._clock.increment();
    this._messageCounter++;
    const msg: BroadcastMessage = {
      id: this._messageCounter,
      sender: this._nodeId,
      vectorClock: this._clock.state().entries,
      payload,
      timestamp: Date.now(),
    };
    this._delivered.add(`${msg.sender}:${msg.id}`);
    this._totalDelivered++;
    return msg;
  }

  receive(msg: BroadcastMessage): DeliveryResult {
    const msgKey = `${msg.sender}:${msg.id}`;
    if (this._delivered.has(msgKey)) {
      return { delivered: [], buffered: 0, totalDelivered: this._totalDelivered };
    }

    this._pending.push(msg);
    this._totalBuffered++;

    return this._tryDeliver();
  }

  processPending(): DeliveryResult {
    return this._tryDeliver();
  }

  vectorClock(): VectorClock {
    return this._clock.clone();
  }

  reset(): void {
    this._pending = [];
    this._delivered.clear();
    this._clock = new VectorClock(this._nodeId);
    this._messageCounter = 0;
    this._totalDelivered = 0;
    this._totalBuffered = 0;
  }

  private _tryDeliver(): DeliveryResult {
    const deliveredNow: BroadcastMessage[] = [];
    let progress = true;

    while (progress) {
      progress = false;
      const remaining: BroadcastMessage[] = [];

      for (const msg of this._pending) {
        const key = `${msg.sender}:${msg.id}`;
        if (this._delivered.has(key)) continue;

        if (this._isCausallyReady(msg)) {
          this._deliver(msg);
          deliveredNow.push(msg);
          progress = true;
        } else {
          remaining.push(msg);
        }
      }

      this._pending = remaining;
    }

    return {
      delivered: deliveredNow,
      buffered: this._pending.length,
      totalDelivered: this._totalDelivered,
    };
  }

  private _isCausallyReady(msg: BroadcastMessage): boolean {
    for (const [node, version] of Object.entries(msg.vectorClock)) {
      if (node === msg.sender) {
        if (this._clock.get(node) < version - 1) return false;
      } else {
        if (this._clock.get(node) < version) return false;
      }
    }
    return true;
  }

  private _deliver(msg: BroadcastMessage): void {
    this._delivered.add(`${msg.sender}:${msg.id}`);
    const remoteClock = VectorClock.fromState(this._nodeId, { entries: msg.vectorClock });
    this._clock.mergeInPlace(remoteClock);
    this._totalDelivered++;
    if (this._deliveryHandler) {
      this._deliveryHandler(msg);
    }
  }
}