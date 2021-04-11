export interface RateLimiterConfig {
  maxTokens: number;
  refillRate: number;
  refillIntervalMs: number;
}

export interface RateLimiterStats {
  tokens: number;
  maxTokens: number;
  totalAcquired: number;
  totalRejected: number;
  lastRefill: number;
}

export class TokenBucketRateLimiter {
  private _tokens: number;
  private _maxTokens: number;
  private _refillRate: number;
  private _refillIntervalMs: number;
  private _lastRefill: number;
  private _totalAcquired: number;
  private _totalRejected: number;
  private _nowFn: () => number;

  constructor(config: Partial<RateLimiterConfig> = {}, nowFn?: () => number) {
    this._maxTokens = config.maxTokens ?? 100;
    this._refillRate = config.refillRate ?? 10;
    this._refillIntervalMs = config.refillIntervalMs ?? 1000;
    this._tokens = this._maxTokens;
    this._nowFn = nowFn ?? (() => Date.now());
    this._lastRefill = this._nowFn();
    this._totalAcquired = 0;
    this._totalRejected = 0;
  }

  tryAcquire(count = 1): boolean {
    this._refill();
    if (this._tokens >= count) {
      this._tokens -= count;
      this._totalAcquired += count;
      return true;
    }
    this._totalRejected += count;
    return false;
  }

  availableTokens(): number {
    this._refill();
    return this._tokens;
  }

  waitTimeMs(count = 1): number {
    this._refill();
    if (this._tokens >= count) return 0;
    const deficit = count - this._tokens;
    const refillsNeeded = Math.ceil(deficit / this._refillRate);
    return refillsNeeded * this._refillIntervalMs;
  }

  reset(): void {
    this._tokens = this._maxTokens;
    this._lastRefill = this._nowFn();
    this._totalAcquired = 0;
    this._totalRejected = 0;
  }

  stats(): RateLimiterStats {
    this._refill();
    return {
      tokens: this._tokens,
      maxTokens: this._maxTokens,
      totalAcquired: this._totalAcquired,
      totalRejected: this._totalRejected,
      lastRefill: this._lastRefill,
    };
  }

  private _refill(): void {
    const now = this._nowFn();
    const elapsed = now - this._lastRefill;
    if (elapsed < this._refillIntervalMs) return;
    const intervals = Math.floor(elapsed / this._refillIntervalMs);
    const refill = intervals * this._refillRate;
    this._tokens = Math.min(this._maxTokens, this._tokens + refill);
    this._lastRefill += intervals * this._refillIntervalMs;
  }
}

export type BackoffStrategy = 'constant' | 'linear' | 'exponential';

export class RetryBackoff {
  private _strategy: BackoffStrategy;
  private _baseMs: number;
  private _maxMs: number;
  private _attempt: number;
  private _jitter: boolean;

  constructor(strategy: BackoffStrategy = 'exponential', baseMs = 1000, maxMs = 30000, jitter = true) {
    this._strategy = strategy;
    this._baseMs = baseMs;
    this._maxMs = maxMs;
    this._attempt = 0;
    this._jitter = jitter;
  }

  nextDelay(): number {
    this._attempt++;
    let delay: number;
    switch (this._strategy) {
      case 'constant':
        delay = this._baseMs;
        break;
      case 'linear':
        delay = this._baseMs * this._attempt;
        break;
      case 'exponential':
        delay = this._baseMs * Math.pow(2, this._attempt - 1);
        break;
    }
    delay = Math.min(delay, this._maxMs);
    if (this._jitter) {
      delay = delay * (0.5 + Math.random() * 0.5);
    }
    return Math.round(delay);
  }

  reset(): void {
    this._attempt = 0;
  }

  get attempt(): number {
    return this._attempt;
  }
}