import { TokenBucketRateLimiter, RetryBackoff } from '../../src/sync/rate-limiter';

describe('TokenBucketRateLimiter', () => {
  it('should allow acquisition within token limit', () => {
    const rl = new TokenBucketRateLimiter({ maxTokens: 10 });
    expect(rl.tryAcquire()).toBe(true);
    expect(rl.tryAcquire(5)).toBe(true);
  });

  it('should reject when tokens exhausted', () => {
    const rl = new TokenBucketRateLimiter({ maxTokens: 3 });
    expect(rl.tryAcquire(3)).toBe(true);
    expect(rl.tryAcquire()).toBe(false);
  });

  it('should refill tokens over time', () => {
    let now = 1000;
    const rl = new TokenBucketRateLimiter(
      { maxTokens: 10, refillRate: 5, refillIntervalMs: 100 },
      () => now
    );
    rl.tryAcquire(10);
    expect(rl.availableTokens()).toBe(0);
    now += 200;
    expect(rl.availableTokens()).toBe(10);
  });

  it('should not exceed maxTokens on refill', () => {
    let now = 1000;
    const rl = new TokenBucketRateLimiter(
      { maxTokens: 10, refillRate: 20, refillIntervalMs: 100 },
      () => now
    );
    now += 1000;
    expect(rl.availableTokens()).toBe(10);
  });

  it('should calculate wait time', () => {
    let now = 1000;
    const rl = new TokenBucketRateLimiter(
      { maxTokens: 10, refillRate: 2, refillIntervalMs: 100 },
      () => now
    );
    rl.tryAcquire(10);
    expect(rl.waitTimeMs(5)).toBe(300);
  });

  it('should track stats', () => {
    const rl = new TokenBucketRateLimiter({ maxTokens: 5 });
    rl.tryAcquire(3);
    rl.tryAcquire(5);
    const stats = rl.stats();
    expect(stats.totalAcquired).toBe(3);
    expect(stats.totalRejected).toBe(5);
    expect(stats.tokens).toBe(2);
  });

  it('should reset', () => {
    const rl = new TokenBucketRateLimiter({ maxTokens: 10 });
    rl.tryAcquire(10);
    rl.reset();
    expect(rl.availableTokens()).toBe(10);
    expect(rl.stats().totalAcquired).toBe(0);
  });
});

describe('RetryBackoff', () => {
  it('should compute constant backoff', () => {
    const rb = new RetryBackoff('constant', 1000, 30000, false);
    expect(rb.nextDelay()).toBe(1000);
    expect(rb.nextDelay()).toBe(1000);
    expect(rb.attempt).toBe(2);
  });

  it('should compute linear backoff', () => {
    const rb = new RetryBackoff('linear', 1000, 30000, false);
    expect(rb.nextDelay()).toBe(1000);
    expect(rb.nextDelay()).toBe(2000);
    expect(rb.nextDelay()).toBe(3000);
  });

  it('should compute exponential backoff', () => {
    const rb = new RetryBackoff('exponential', 1000, 30000, false);
    expect(rb.nextDelay()).toBe(1000);
    expect(rb.nextDelay()).toBe(2000);
    expect(rb.nextDelay()).toBe(4000);
    expect(rb.nextDelay()).toBe(8000);
  });

  it('should cap at maxMs', () => {
    const rb = new RetryBackoff('exponential', 1000, 5000, false);
    rb.nextDelay();
    rb.nextDelay();
    rb.nextDelay();
    expect(rb.nextDelay()).toBe(5000);
  });

  it('should reset attempt counter', () => {
    const rb = new RetryBackoff('exponential', 1000, 30000, false);
    rb.nextDelay();
    rb.nextDelay();
    rb.reset();
    expect(rb.attempt).toBe(0);
    expect(rb.nextDelay()).toBe(1000);
  });

  it('should apply jitter', () => {
    const rb = new RetryBackoff('constant', 1000, 30000, true);
    const delays = Array.from({ length: 10 }, () => {
      rb.reset();
      return rb.nextDelay();
    });
    const allSame = delays.every(d => d === delays[0]);
    expect(allSame).toBe(false);
    for (const d of delays) {
      expect(d).toBeGreaterThanOrEqual(500);
      expect(d).toBeLessThanOrEqual(1000);
    }
  });
});