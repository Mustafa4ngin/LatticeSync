import { NetworkSimulator } from '../../src/sync/network-simulator';

describe('NetworkSimulator', () => {
  it('should send and deliver messages after latency', () => {
    const net = new NetworkSimulator({ latencyMs: 50, jitter: 0, packetLossRate: 0 });
    net.send('a', 'b', { type: 'test' });
    expect(net.tick(30)).toHaveLength(0);
    expect(net.tick(25)).toHaveLength(1);
  });

  it('should track delivered count', () => {
    const net = new NetworkSimulator({ latencyMs: 10, jitter: 0 });
    net.send('a', 'b', { type: 'test' });
    net.send('a', 'c', { type: 'test' });
    net.tick(15);
    expect(net.deliveredCount()).toBe(2);
  });

  it('should partition nodes', () => {
    const net = new NetworkSimulator({ latencyMs: 10, jitter: 0 });
    net.partition('a');
    const msg = net.send('a', 'b', { type: 'test' });
    expect(msg.dropped).toBe(true);
    expect(net.pendingCount()).toBe(0);
  });

  it('should heal partitions', () => {
    const net = new NetworkSimulator({ latencyMs: 10, jitter: 0 });
    net.partition('a');
    net.heal('a');
    const msg = net.send('a', 'b', { type: 'test' });
    expect(msg.dropped).toBe(false);
  });

  it('should advanceTo a specific time', () => {
    const net = new NetworkSimulator({ latencyMs: 50, jitter: 0 });
    net.send('a', 'b', { type: 't1' });
    const msgs = net.advanceTo(100);
    expect(msgs.length).toBeGreaterThanOrEqual(1);
    expect(net.time).toBeGreaterThanOrEqual(100);
  });

  it('should report stats', () => {
    const net = new NetworkSimulator({ latencyMs: 10, jitter: 0 });
    net.send('a', 'b', { type: 'test' });
    net.tick(15);
    const stats = net.stats();
    expect(stats.totalSent).toBe(1);
    expect(stats.totalDelivered).toBe(1);
  });

  it('should reset all state', () => {
    const net = new NetworkSimulator({ latencyMs: 10 });
    net.send('a', 'b', { type: 'test' });
    net.tick(15);
    net.reset();
    expect(net.deliveredCount()).toBe(0);
    expect(net.time).toBe(0);
  });

  it('should apply jitter to latency', () => {
    const net = new NetworkSimulator({ latencyMs: 100, jitter: 0.5 });
    const deliverTimes: number[] = [];
    for (let i = 0; i < 20; i++) {
      const msg = net.send('a', 'b', { type: 'test' });
      if (!msg.dropped) deliverTimes.push(msg.deliverAt);
    }
    const allSame = deliverTimes.every(t => t === deliverTimes[0]);
    expect(allSame).toBe(false);
  });
});