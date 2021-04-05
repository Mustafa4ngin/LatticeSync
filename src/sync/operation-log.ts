import { NodeId, Operation, OperationType } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface LogEntry {
  operation: Operation;
  vectorClock: Record<string, number>;
  sequence: number;
  causalDeps: number[];
}

export interface OperationLogState {
  nodeId: NodeId;
  entries: LogEntry[];
  vectorClock: Record<string, number>;
}

export class OperationLog {
  private _nodeId: NodeId;
  private _entries: LogEntry[];
  private _clock: VectorClock;
  private _sequence: number;
  private _delivered: Set<string>;
  private _deliveredSeqs: Set<number>;
  private _pendingBuffer: LogEntry[];
  private _maxSize: number;

  constructor(nodeId: NodeId, maxSize = 50000) {
    this._nodeId = nodeId;
    this._entries = [];
    this._clock = new VectorClock(nodeId);
    this._sequence = 0;
    this._delivered = new Set();
    this._deliveredSeqs = new Set();
    this._pendingBuffer = [];
    this._maxSize = maxSize;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get length(): number {
    return this._entries.length;
  }

  append(type: OperationType, key?: string, value?: unknown): LogEntry {
    this._sequence++;
    this._clock.increment();
    const op: Operation = {
      type,
      nodeId: this._nodeId,
      timestamp: Date.now(),
      key,
      value,
    };
    const deps = this._computeCausalDeps();
    const entry: LogEntry = {
      operation: op,
      vectorClock: this._clock.state().entries,
      sequence: this._sequence,
      causalDeps: deps,
    };
    this._entries.push(entry);
    this._delivered.add(this._entryKey(entry));
    this._deliveredSeqs.add(entry.sequence);
    if (this._entries.length > this._maxSize) {
      this._entries = this._entries.slice(-this._maxSize);
    }
    return entry;
  }

  receive(remote: LogEntry[]): number {
    let applied = 0;
    let remaining = remote.filter(e => !this._delivered.has(this._entryKey(e)));

    let progress = true;
    while (progress && remaining.length > 0) {
      progress = false;
      const next: LogEntry[] = [];
      for (const entry of remaining) {
        const key = this._entryKey(entry);
        if (this._delivered.has(key)) {
          progress = true;
          continue;
        }
        if (this._causallyReady(entry)) {
          this._entries.push(entry);
          this._delivered.add(key);
          this._deliveredSeqs.add(entry.sequence);
          this._clock.mergeInPlace(
            VectorClock.fromState(this._nodeId, { entries: entry.vectorClock })
          );
          applied++;
          progress = true;
        } else {
          next.push(entry);
        }
      }
      remaining = next;
    }

    this._pendingBuffer.push(...remaining);
    return applied;
  }

  processPending(): number {
    if (this._pendingBuffer.length === 0) return 0;
    const applied = this.receive(this._pendingBuffer);
    this._pendingBuffer = this._pendingBuffer.filter(
      e => !this._delivered.has(this._entryKey(e))
    );
    return applied;
  }

  entriesSince(sequence: number): LogEntry[] {
    return this._entries.filter(e => e.sequence > sequence);
  }

  entriesByNode(nodeId: NodeId): LogEntry[] {
    return this._entries.filter(e => e.operation.nodeId === nodeId);
  }

  entriesByType(type: OperationType): LogEntry[] {
    return this._entries.filter(e => e.operation.type === type);
  }

  entriesForKey(key: string): LogEntry[] {
    return this._entries.filter(e => e.operation.key === key);
  }

  pendingCount(): number {
    return this._pendingBuffer.length;
  }

  state(): OperationLogState {
    return {
      nodeId: this._nodeId,
      entries: [...this._entries],
      vectorClock: this._clock.state().entries,
    };
  }

  vectorClock(): VectorClock {
    return this._clock.clone();
  }

  compact(keepLast: number): number {
    if (this._entries.length <= keepLast) return 0;
    const removed = this._entries.length - keepLast;
    this._entries = this._entries.slice(-keepLast);
    return removed;
  }

  clear(): void {
    this._entries = [];
    this._delivered.clear();
    this._deliveredSeqs.clear();
    this._pendingBuffer = [];
    this._sequence = 0;
  }

  private _computeCausalDeps(): number[] {
    if (this._entries.length === 0) return [];
    const last = this._entries[this._entries.length - 1];
    return [last.sequence];
  }

  private _causallyReady(entry: LogEntry): boolean {
    for (const dep of entry.causalDeps) {
      if (dep > 0 && !this._deliveredSeqs.has(dep)) return false;
    }
    return true;
  }

  private _entryKey(entry: LogEntry): string {
    return `${entry.operation.nodeId}:${entry.sequence}`;
  }
}