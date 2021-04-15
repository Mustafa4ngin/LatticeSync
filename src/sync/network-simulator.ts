import { NodeId, CRDTState } from '../core/types';

export interface NetworkConfig {
  latencyMs: number;
  jitter: number;
  packetLossRate: number;
  partitioned: Set<string>;
}

export interface NetworkMessage {
  id: number;
  from: NodeId;
  to: NodeId;
  payload: CRDTState;
  sentAt: number;
  deliverAt: number;
  dropped: boolean;
}

export interface NetworkStats {
  totalSent: number;
  totalDelivered: number;
  totalDropped: number;
  totalPartitioned: number;
  averageLatency: number;
}

export class NetworkSimulator {
  private _config: NetworkConfig;
  private _messages: NetworkMessage[];
  private _delivered: NetworkMessage[];
  private _counter: number;
  private _now: number;
  private _latencies: number[];

  constructor(config?: Partial<NetworkConfig>) {
    this._config = {
      latencyMs: config?.latencyMs ?? 50,
      jitter: config?.jitter ?? 0.2,
      packetLossRate: config?.packetLossRate ?? 0,
      partitioned: config?.partitioned ?? new Set(),
    };
    this._messages = [];
    this._delivered = [];
    this._counter = 0;
    this._now = 0;
    this._latencies = [];
  }

  get time(): number {
    return this._now;
  }

  send(from: NodeId, to: NodeId, payload: CRDTState): NetworkMessage {
    this._counter++;
    const pairKey = [from, to].sort().join('<->');
    const partitioned = this._config.partitioned.has(pairKey) ||
                        this._config.partitioned.has(from) ||
                        this._config.partitioned.has(to);

    const dropped = partitioned || Math.random() < this._config.packetLossRate;

    const jitterFactor = 1 + (Math.random() * 2 - 1) * this._config.jitter;
    const latency = Math.max(1, Math.round(this._config.latencyMs * jitterFactor));

    const msg: NetworkMessage = {
      id: this._counter,
      from,
      to,
      payload,
      sentAt: this._now,
      deliverAt: this._now + latency,
      dropped,
    };

    if (!dropped) {
      this._messages.push(msg);
      this._latencies.push(latency);
    }

    return msg;
  }

  tick(deltaMs = 1): NetworkMessage[] {
    this._now += deltaMs;
    const ready: NetworkMessage[] = [];
    const remaining: NetworkMessage[] = [];

    for (const msg of this._messages) {
      if (msg.deliverAt <= this._now) {
        ready.push(msg);
        this._delivered.push(msg);
      } else {
        remaining.push(msg);
      }
    }

    this._messages = remaining;
    return ready;
  }

  advanceTo(time: number): NetworkMessage[] {
    const all: NetworkMessage[] = [];
    while (this._now < time) {
      const step = Math.min(time - this._now, this._config.latencyMs);
      all.push(...this.tick(step));
    }
    return all;
  }

  partition(nodeOrPair: string): void {
    this._config.partitioned.add(nodeOrPair);
  }

  heal(nodeOrPair: string): void {
    this._config.partitioned.delete(nodeOrPair);
  }

  healAll(): void {
    this._config.partitioned.clear();
  }

  isPartitioned(nodeOrPair: string): boolean {
    return this._config.partitioned.has(nodeOrPair);
  }

  pendingCount(): number {
    return this._messages.length;
  }

  deliveredCount(): number {
    return this._delivered.length;
  }

  stats(): NetworkStats {
    const totalSent = this._counter;
    const totalDelivered = this._delivered.length;
    const totalDropped = totalSent - totalDelivered - this._messages.length;
    const avgLat = this._latencies.length > 0
      ? this._latencies.reduce((a, b) => a + b, 0) / this._latencies.length
      : 0;
    return {
      totalSent,
      totalDelivered,
      totalDropped: Math.max(0, totalDropped),
      totalPartitioned: this._config.partitioned.size,
      averageLatency: Math.round(avgLat * 100) / 100,
    };
  }

  reset(): void {
    this._messages = [];
    this._delivered = [];
    this._counter = 0;
    this._now = 0;
    this._latencies = [];
    this._config.partitioned.clear();
  }
}