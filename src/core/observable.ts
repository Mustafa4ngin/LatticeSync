export type CRDTEventType = 'change' | 'merge' | 'delete' | 'compact' | 'sync';

export interface CRDTEvent<T = unknown> {
  type: CRDTEventType;
  source: string;
  timestamp: number;
  key?: string;
  value?: T;
  metadata?: Record<string, unknown>;
}

export type CRDTEventHandler<T = unknown> = (event: CRDTEvent<T>) => void;

export class CRDTEventEmitter<T = unknown> {
  private _listeners: Map<CRDTEventType, Set<CRDTEventHandler<T>>>;
  private _allListeners: Set<CRDTEventHandler<T>>;
  private _maxListeners: number;
  private _eventCount: number;
  private _paused: boolean;
  private _queue: CRDTEvent<T>[];

  constructor(maxListeners = 50) {
    this._listeners = new Map();
    this._allListeners = new Set();
    this._maxListeners = maxListeners;
    this._eventCount = 0;
    this._paused = false;
    this._queue = [];
  }

  on(type: CRDTEventType, handler: CRDTEventHandler<T>): () => void {
    if (!this._listeners.has(type)) {
      this._listeners.set(type, new Set());
    }
    const set = this._listeners.get(type)!;
    if (set.size >= this._maxListeners) {
      throw new Error(`Max listeners (${this._maxListeners}) exceeded for event '${type}'`);
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  onAny(handler: CRDTEventHandler<T>): () => void {
    if (this._allListeners.size >= this._maxListeners) {
      throw new Error(`Max listeners (${this._maxListeners}) exceeded for wildcard`);
    }
    this._allListeners.add(handler);
    return () => this._allListeners.delete(handler);
  }

  once(type: CRDTEventType, handler: CRDTEventHandler<T>): () => void {
    const wrapper: CRDTEventHandler<T> = (event) => {
      unsub();
      handler(event);
    };
    const unsub = this.on(type, wrapper);
    return unsub;
  }

  off(type: CRDTEventType, handler: CRDTEventHandler<T>): boolean {
    const set = this._listeners.get(type);
    return set ? set.delete(handler) : false;
  }

  emit(event: CRDTEvent<T>): void {
    this._eventCount++;
    if (this._paused) {
      this._queue.push(event);
      return;
    }
    this._dispatch(event);
  }

  pause(): void {
    this._paused = true;
  }

  resume(): void {
    this._paused = false;
    const queued = this._queue.splice(0);
    for (const event of queued) {
      this._dispatch(event);
    }
  }

  removeAllListeners(type?: CRDTEventType): void {
    if (type) {
      this._listeners.delete(type);
    } else {
      this._listeners.clear();
      this._allListeners.clear();
    }
  }

  listenerCount(type?: CRDTEventType): number {
    if (type) {
      return (this._listeners.get(type)?.size ?? 0) + this._allListeners.size;
    }
    let total = this._allListeners.size;
    for (const set of this._listeners.values()) {
      total += set.size;
    }
    return total;
  }

  get eventCount(): number {
    return this._eventCount;
  }

  get isPaused(): boolean {
    return this._paused;
  }

  get queueSize(): number {
    return this._queue.length;
  }

  private _dispatch(event: CRDTEvent<T>): void {
    const handlers = this._listeners.get(event.type);
    if (handlers) {
      for (const handler of handlers) {
        handler(event);
      }
    }
    for (const handler of this._allListeners) {
      handler(event);
    }
  }
}