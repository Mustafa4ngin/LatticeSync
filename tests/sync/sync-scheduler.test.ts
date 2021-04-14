import { SyncScheduler } from '../../src/sync/sync-scheduler';

describe('SyncScheduler', () => {
  it('should schedule and dequeue tasks', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxConcurrent: 3 }, () => now);
    sched.schedule('peer-1');
    const task = sched.dequeue();
    expect(task).not.toBeNull();
    expect(task!.peerId).toBe('peer-1');
    expect(task!.status).toBe('active');
  });

  it('should respect maxConcurrent', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxConcurrent: 1 }, () => now);
    sched.schedule('peer-1');
    sched.schedule('peer-2');
    sched.dequeue();
    expect(sched.dequeue()).toBeNull();
    expect(sched.activeCount).toBe(1);
  });

  it('should complete tasks', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', {}, () => now);
    sched.schedule('peer-1');
    sched.dequeue();
    sched.complete('peer-1');
    expect(sched.activeCount).toBe(0);
    expect(sched.stats().totalCompleted).toBe(1);
  });

  it('should retry failed tasks with backoff', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxRetries: 3, backoffBaseMs: 100 }, () => now);
    sched.schedule('peer-1');
    sched.dequeue();
    sched.fail('peer-1');
    expect(sched.pendingCount).toBe(1);
    expect(sched.dequeue()).toBeNull();
    now += 200;
    const retry = sched.dequeue();
    expect(retry).not.toBeNull();
    expect(retry!.attempts).toBe(2);
  });

  it('should give up after maxRetries', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxRetries: 2, backoffBaseMs: 10 }, () => now);
    sched.schedule('peer-1');
    sched.dequeue();
    sched.fail('peer-1');
    now += 100;
    sched.dequeue();
    sched.fail('peer-1');
    expect(sched.pendingCount).toBe(0);
    expect(sched.stats().totalFailed).toBe(1);
  });

  it('should prioritize high over normal over low', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxConcurrent: 10, rateLimitTokens: 100 }, () => now);
    sched.schedule('low-1', 'low');
    sched.schedule('high-1', 'high');
    sched.schedule('normal-1', 'normal');
    const t1 = sched.dequeue()!;
    const t2 = sched.dequeue()!;
    const t3 = sched.dequeue()!;
    expect(t1.peerId).toBe('high-1');
    expect(t2.peerId).toBe('normal-1');
    expect(t3.peerId).toBe('low-1');
  });

  it('should not schedule duplicate peers', () => {
    const sched = new SyncScheduler('a');
    sched.schedule('peer-1');
    expect(sched.schedule('peer-1')).toBeNull();
  });

  it('should cancel pending tasks', () => {
    const sched = new SyncScheduler('a');
    sched.schedule('peer-1');
    expect(sched.cancel('peer-1')).toBe(true);
    expect(sched.pendingCount).toBe(0);
  });

  it('should cancel active tasks', () => {
    const sched = new SyncScheduler('a');
    sched.schedule('peer-1');
    sched.dequeue();
    expect(sched.cancel('peer-1')).toBe(true);
    expect(sched.activeCount).toBe(0);
  });

  it('should report activePeers and pendingPeers', () => {
    const sched = new SyncScheduler('a', { maxConcurrent: 1 });
    sched.schedule('peer-1');
    sched.schedule('peer-2');
    sched.dequeue();
    expect(sched.activePeers()).toEqual(['peer-1']);
    expect(sched.pendingPeers()).toEqual(['peer-2']);
  });

  it('should reset all state', () => {
    const sched = new SyncScheduler('a');
    sched.schedule('peer-1');
    sched.dequeue();
    sched.reset();
    expect(sched.activeCount).toBe(0);
    expect(sched.pendingCount).toBe(0);
    expect(sched.stats().totalScheduled).toBe(0);
  });

  it('should rate limit dequeue operations', () => {
    let now = 1000;
    const sched = new SyncScheduler('a', { maxConcurrent: 100, rateLimitTokens: 2, rateLimitRefillRate: 1, rateLimitIntervalMs: 1000 }, () => now);
    sched.schedule('p1');
    sched.schedule('p2');
    sched.schedule('p3');
    sched.dequeue();
    sched.dequeue();
    expect(sched.dequeue()).toBeNull();
    now += 1000;
    expect(sched.dequeue()).not.toBeNull();
  });
});