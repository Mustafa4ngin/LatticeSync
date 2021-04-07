import { NodeId, Timestamp } from '../core/types';

export interface LamportState {
  nodeId: NodeId;
  counter: number;
}

export class LamportClock {
  private _nodeId: NodeId;
  private _counter: number;
  private _history: Array<{ event: string; counter: number; wallTime: number }>;
  private _maxHistorySize: number;

  constructor(nodeId: NodeId, initialCounter = 0, maxHistory = 1000) {
    this._nodeId = nodeId;
    this._counter = initialCounter;
    this._maxHistorySize = maxHistory;
    this._history = [];
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get counter(): number {
    return this._counter;
  }

  get history(): ReadonlyArray<{ event: string; counter: number; wallTime: number }> {
    return this._history;
  }

  tick(event = 'local'): Timestamp {
    this._counter++;
    this._recordHistory(event);
    return this._counter;
  }

  send(event = 'send'): Timestamp {
    this._counter++;
    this._recordHistory(event);
    return this._counter;
  }

  receive(remoteTimestamp: Timestamp, event = 'receive'): Timestamp {
    this._counter = Math.max(this._counter, remoteTimestamp) + 1;
    this._recordHistory(event);
    return this._counter;
  }

  witness(remoteTimestamp: Timestamp): void {
    if (remoteTimestamp > this._counter) {
      this._counter = remoteTimestamp;
    }
  }

  happensBefore(localTs: Timestamp, remoteTs: Timestamp): boolean {
    return localTs < remoteTs;
  }

  concurrent(tsA: Timestamp, tsB: Timestamp): boolean {
    return tsA === tsB;
  }

  state(): LamportState {
    return { nodeId: this._nodeId, counter: this._counter };
  }

  merge(remote: LamportState): void {
    this._counter = Math.max(this._counter, remote.counter);
  }

  reset(): void {
    this._counter = 0;
    this._history = [];
  }

  fork(newNodeId: NodeId): LamportClock {
    return new LamportClock(newNodeId, this._counter, this._maxHistorySize);
  }

  distanceTo(other: LamportClock): number {
    return Math.abs(this._counter - other._counter);
  }

  serialize(): string {
    return JSON.stringify({ nodeId: this._nodeId, counter: this._counter });
  }

  static deserialize(data: string): LamportClock {
    const parsed = JSON.parse(data);
    return new LamportClock(parsed.nodeId, parsed.counter);
  }

  private _recordHistory(event: string): void {
    this._history.push({ event, counter: this._counter, wallTime: Date.now() });
    if (this._history.length > this._maxHistorySize) {
      this._history.splice(0, this._history.length - this._maxHistorySize);
    }
  }
}