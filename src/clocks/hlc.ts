import { NodeId } from '../core/types';
import { CausalityViolationError } from '../core/errors';

export interface HLCTimestamp {
  wallClock: number;
  logical: number;
  nodeId: NodeId;
}

export class HybridLogicalClock {
  private _nodeId: NodeId;
  private _wallClock: number;
  private _logical: number;
  private _maxDrift: number;
  private _physicalClockFn: () => number;
  private _lastSent: HLCTimestamp | null;
  private _eventCount: number;
  private _driftHistory: number[];
  private _driftHistoryHead: number;
  private _driftHistoryCount: number;
  private _maxDriftHistorySize: number;

  constructor(
    nodeId: NodeId,
    options?: {
      maxDrift?: number;
      physicalClock?: () => number;
      maxDriftHistory?: number;
    }
  ) {
    this._nodeId = nodeId;
    this._maxDrift = options?.maxDrift ?? 60000;
    this._physicalClockFn = options?.physicalClock ?? (() => Date.now());
    this._maxDriftHistorySize = options?.maxDriftHistory ?? 100;
    this._wallClock = this._physicalClockFn();
    this._logical = 0;
    this._lastSent = null;
    this._eventCount = 0;
    this._driftHistory = new Array(this._maxDriftHistorySize);
    this._driftHistoryHead = 0;
    this._driftHistoryCount = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get eventCount(): number {
    return this._eventCount;
  }

  now(): HLCTimestamp {
    const physicalNow = this._physicalClockFn();
    if (physicalNow > this._wallClock) {
      this._wallClock = physicalNow;
      this._logical = 0;
    } else {
      this._logical++;
    }
    this._eventCount++;
    const ts: HLCTimestamp = {
      wallClock: this._wallClock,
      logical: this._logical,
      nodeId: this._nodeId,
    };
    this._lastSent = ts;
    return ts;
  }

  receive(remote: HLCTimestamp): HLCTimestamp {
    const physicalNow = this._physicalClockFn();
    const drift = Math.abs(remote.wallClock - physicalNow);

    this._driftHistory[this._driftHistoryHead] = drift;
    this._driftHistoryHead = (this._driftHistoryHead + 1) % this._maxDriftHistorySize;
    if (this._driftHistoryCount < this._maxDriftHistorySize) {
      this._driftHistoryCount++;
    }

    if (drift > this._maxDrift) {
      throw new CausalityViolationError(
        remote.nodeId,
        this._nodeId,
        physicalNow,
        remote.wallClock
      );
    }

    const maxWall = Math.max(physicalNow, this._wallClock, remote.wallClock);

    if (maxWall === this._wallClock && maxWall === remote.wallClock) {
      this._logical = Math.max(this._logical, remote.logical) + 1;
    } else if (maxWall === this._wallClock) {
      this._logical++;
    } else if (maxWall === remote.wallClock) {
      this._logical = remote.logical + 1;
    } else {
      this._logical = 0;
    }

    this._wallClock = maxWall;
    this._eventCount++;

    const ts: HLCTimestamp = {
      wallClock: this._wallClock,
      logical: this._logical,
      nodeId: this._nodeId,
    };
    this._lastSent = ts;
    return ts;
  }

  lastSent(): HLCTimestamp | null {
    return this._lastSent;
  }

  averageDrift(): number {
    if (this._driftHistoryCount === 0) return 0;
    let sum = 0;
    for (let i = 0; i < this._driftHistoryCount; i++) {
      sum += this._driftHistory[i];
    }
    return sum / this._driftHistoryCount;
  }

  maxObservedDrift(): number {
    if (this._driftHistoryCount === 0) return 0;
    let max = this._driftHistory[0];
    for (let i = 1; i < this._driftHistoryCount; i++) {
      if (this._driftHistory[i] > max) max = this._driftHistory[i];
    }
    return max;
  }

  static compare(a: HLCTimestamp, b: HLCTimestamp): number {
    if (a.wallClock !== b.wallClock) return a.wallClock - b.wallClock;
    if (a.logical !== b.logical) return a.logical - b.logical;
    return a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0;
  }

  static equal(a: HLCTimestamp, b: HLCTimestamp): boolean {
    return a.wallClock === b.wallClock && a.logical === b.logical && a.nodeId === b.nodeId;
  }

  static happensBefore(a: HLCTimestamp, b: HLCTimestamp): boolean {
    return HybridLogicalClock.compare(a, b) < 0;
  }

  static max(a: HLCTimestamp, b: HLCTimestamp): HLCTimestamp {
    return HybridLogicalClock.compare(a, b) >= 0 ? a : b;
  }

  static min(a: HLCTimestamp, b: HLCTimestamp): HLCTimestamp {
    return HybridLogicalClock.compare(a, b) <= 0 ? a : b;
  }

  serialize(): string {
    return JSON.stringify({
      nodeId: this._nodeId,
      wallClock: this._wallClock,
      logical: this._logical,
    });
  }

  static serializeTimestamp(ts: HLCTimestamp): string {
    return `${ts.wallClock.toString(36)}:${ts.logical.toString(36)}:${ts.nodeId}`;
  }

  static parseTimestamp(encoded: string): HLCTimestamp {
    const parts = encoded.split(':');
    return {
      wallClock: parseInt(parts[0], 36),
      logical: parseInt(parts[1], 36),
      nodeId: parts.slice(2).join(':'),
    };
  }

  fork(newNodeId: NodeId): HybridLogicalClock {
    const clock = new HybridLogicalClock(newNodeId, {
      maxDrift: this._maxDrift,
      physicalClock: this._physicalClockFn,
    });
    clock._wallClock = this._wallClock;
    clock._logical = this._logical;
    return clock;
  }
}