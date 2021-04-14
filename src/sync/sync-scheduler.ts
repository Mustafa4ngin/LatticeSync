import { NodeId } from '../core/types';
import { TokenBucketRateLimiter, RetryBackoff } from './rate-limiter';

export type SyncPriority = 'high' | 'normal' | 'low';

export interface SyncTask {
  peerId: NodeId;
  priority: SyncPriority;
  scheduledAt: number;
  attempts: number;
  lastAttempt: number;
  nextEligible: number;
  status: 'pending' | 'active' | 'completed' | 'failed';
}

export interface SyncSchedulerConfig {
  maxConcurrent: number;
  maxRetries: number;
  rateLimitTokens: number;
  rateLimitRefillRate: number;
  rateLimitIntervalMs: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
}

export interface SchedulerStats {
  totalScheduled: number;
  totalCompleted: number;
  totalFailed: number;
  activeCount: number;
  pendingCount: number;
  rateLimiterTokens: number;
}

const PRIORITY_WEIGHT: Record<SyncPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export class SyncScheduler {
  private _nodeId: NodeId;
  private _config: SyncSchedulerConfig;
  private _queue: SyncTask[];
  private _active: Map<NodeId, SyncTask>;
  private _backoffs: Map<NodeId, RetryBackoff>;
  private _rateLimiter: TokenBucketRateLimiter;
  private _totalScheduled: number;
  private _totalCompleted: number;
  private _totalFailed: number;
  private _nowFn: () => number;

  constructor(nodeId: NodeId, config?: Partial<SyncSchedulerConfig>, nowFn?: () => number) {
    this._nodeId = nodeId;
    this._config = {
      maxConcurrent: config?.maxConcurrent ?? 3,
      maxRetries: config?.maxRetries ?? 5,
      rateLimitTokens: config?.rateLimitTokens ?? 50,
      rateLimitRefillRate: config?.rateLimitRefillRate ?? 10,
      rateLimitIntervalMs: config?.rateLimitIntervalMs ?? 1000,
      backoffBaseMs: config?.backoffBaseMs ?? 1000,
      backoffMaxMs: config?.backoffMaxMs ?? 30000,
    };
    this._queue = [];
    this._active = new Map();
    this._backoffs = new Map();
    this._nowFn = nowFn ?? (() => Date.now());
    this._rateLimiter = new TokenBucketRateLimiter(
      {
        maxTokens: this._config.rateLimitTokens,
        refillRate: this._config.rateLimitRefillRate,
        refillIntervalMs: this._config.rateLimitIntervalMs,
      },
      this._nowFn
    );
    this._totalScheduled = 0;
    this._totalCompleted = 0;
    this._totalFailed = 0;
  }

  schedule(peerId: NodeId, priority: SyncPriority = 'normal'): SyncTask | null {
    if (this._active.has(peerId)) return null;
    if (this._queue.some(t => t.peerId === peerId)) return null;

    const now = this._nowFn();
    const task: SyncTask = {
      peerId,
      priority,
      scheduledAt: now,
      attempts: 0,
      lastAttempt: 0,
      nextEligible: now,
      status: 'pending',
    };
    this._queue.push(task);
    this._totalScheduled++;
    this._sortQueue();
    return task;
  }

  dequeue(): SyncTask | null {
    if (this._active.size >= this._config.maxConcurrent) return null;
    if (!this._rateLimiter.tryAcquire()) return null;

    const now = this._nowFn();
    const idx = this._queue.findIndex(t => t.nextEligible <= now);
    if (idx === -1) return null;

    const task = this._queue.splice(idx, 1)[0];
    task.status = 'active';
    task.attempts++;
    task.lastAttempt = now;
    this._active.set(task.peerId, task);
    return task;
  }

  complete(peerId: NodeId): void {
    const task = this._active.get(peerId);
    if (!task) return;
    task.status = 'completed';
    this._active.delete(peerId);
    this._backoffs.delete(peerId);
    this._totalCompleted++;
  }

  fail(peerId: NodeId): void {
    const task = this._active.get(peerId);
    if (!task) return;
    this._active.delete(peerId);

    if (task.attempts >= this._config.maxRetries) {
      task.status = 'failed';
      this._totalFailed++;
      return;
    }

    if (!this._backoffs.has(peerId)) {
      this._backoffs.set(peerId, new RetryBackoff(
        'exponential', this._config.backoffBaseMs, this._config.backoffMaxMs, true
      ));
    }
    const backoff = this._backoffs.get(peerId)!;
    const delay = backoff.nextDelay();
    task.status = 'pending';
    task.nextEligible = this._nowFn() + delay;
    this._queue.push(task);
    this._sortQueue();
  }

  cancel(peerId: NodeId): boolean {
    const activeTask = this._active.get(peerId);
    if (activeTask) {
      this._active.delete(peerId);
      this._backoffs.delete(peerId);
      return true;
    }
    const idx = this._queue.findIndex(t => t.peerId === peerId);
    if (idx !== -1) {
      this._queue.splice(idx, 1);
      this._backoffs.delete(peerId);
      return true;
    }
    return false;
  }

  get activeCount(): number {
    return this._active.size;
  }

  get pendingCount(): number {
    return this._queue.length;
  }

  activePeers(): NodeId[] {
    return [...this._active.keys()];
  }

  pendingPeers(): NodeId[] {
    return this._queue.map(t => t.peerId);
  }

  stats(): SchedulerStats {
    return {
      totalScheduled: this._totalScheduled,
      totalCompleted: this._totalCompleted,
      totalFailed: this._totalFailed,
      activeCount: this._active.size,
      pendingCount: this._queue.length,
      rateLimiterTokens: this._rateLimiter.availableTokens(),
    };
  }

  reset(): void {
    this._queue = [];
    this._active.clear();
    this._backoffs.clear();
    this._rateLimiter.reset();
    this._totalScheduled = 0;
    this._totalCompleted = 0;
    this._totalFailed = 0;
  }

  private _sortQueue(): void {
    this._queue.sort((a, b) => {
      const pw = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pw !== 0) return pw;
      return a.scheduledAt - b.scheduledAt;
    });
  }
}