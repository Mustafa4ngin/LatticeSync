import { CausalBroadcast } from '../../src/sync/causal-broadcast';

describe('CausalBroadcast', () => {
  it('should broadcast and track own messages', () => {
    const cb = new CausalBroadcast('a');
    const msg = cb.broadcast({ type: 'test' });
    expect(msg.sender).toBe('a');
    expect(msg.id).toBe(1);
    expect(cb.totalDelivered).toBe(1);
  });

  it('should deliver causally ready messages', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');
    const msg1 = a.broadcast({ type: 'v1' });
    const result = b.receive(msg1);
    expect(result.delivered).toHaveLength(1);
    expect(result.delivered[0].payload).toEqual({ type: 'v1' });
  });

  it('should buffer out-of-order messages', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');

    const msg1 = a.broadcast({ type: 'v1' });
    const msg2 = a.broadcast({ type: 'v2' });

    const result = b.receive(msg2);
    expect(result.delivered).toHaveLength(0);
    expect(result.buffered).toBe(1);

    const result2 = b.receive(msg1);
    expect(result2.delivered.length).toBeGreaterThanOrEqual(1);
  });

  it('should deduplicate messages', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');
    const msg = a.broadcast({ type: 'test' });
    b.receive(msg);
    const result = b.receive(msg);
    expect(result.delivered).toHaveLength(0);
  });

  it('should invoke delivery handler', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');
    const received: any[] = [];
    b.onDeliver((msg) => received.push(msg.payload));
    const msg = a.broadcast({ type: 'hello' });
    b.receive(msg);
    expect(received).toEqual([{ type: 'hello' }]);
  });

  it('should process pending after new arrivals', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');
    const msg1 = a.broadcast({ type: 'v1' });
    const msg2 = a.broadcast({ type: 'v2' });
    const msg3 = a.broadcast({ type: 'v3' });

    b.receive(msg3);
    b.receive(msg2);
    expect(b.pendingCount).toBe(2);

    b.receive(msg1);
    expect(b.pendingCount).toBe(0);
    expect(b.totalDelivered).toBe(3);
  });

  it('should reset all state', () => {
    const cb = new CausalBroadcast('a');
    cb.broadcast({ type: 'test' });
    cb.reset();
    expect(cb.totalDelivered).toBe(0);
    expect(cb.pendingCount).toBe(0);
  });

  it('should handle multi-node causal delivery', () => {
    const a = new CausalBroadcast('a');
    const b = new CausalBroadcast('b');
    const c = new CausalBroadcast('c');

    const m1 = a.broadcast({ type: 'from-a' });
    b.receive(m1);
    c.receive(m1);
    expect(c.totalDelivered).toBe(1);

    const m2 = b.broadcast({ type: 'from-b' });
    const result = c.receive(m2);
    expect(result.delivered.length + result.buffered).toBeGreaterThanOrEqual(1);
  });
});