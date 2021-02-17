import { GCounter } from '../../src/counters/g-counter';

describe('GCounter', () => {
  it('should start at 0', () => {
    const c = new GCounter('a');
    expect(c.value()).toBe(0);
  });

  it('should increment by 1', () => {
    const c = new GCounter('a');
    c.increment();
    expect(c.value()).toBe(1);
  });

  it('should increment by custom amount', () => {
    const c = new GCounter('a');
    c.increment(5);
    expect(c.value()).toBe(5);
  });

  it('should reject non-positive increment', () => {
    const c = new GCounter('a');
    expect(() => c.increment(0)).toThrow();
    expect(() => c.increment(-1)).toThrow();
  });

  it('should return local value', () => {
    const c = new GCounter('a');
    c.increment(3);
    expect(c.localValue()).toBe(3);
  });

  it('should return node value', () => {
    const c = new GCounter('a');
    c.increment(4);
    expect(c.nodeValue('a')).toBe(4);
    expect(c.nodeValue('b')).toBe(0);
  });

  it('should merge two counters', () => {
    const a = new GCounter('a');
    a.increment(5);
    const b = new GCounter('b');
    b.increment(3);
    a.merge(b.state());
    expect(a.value()).toBe(8);
  });

  it('should merge idempotently', () => {
    const a = new GCounter('a');
    a.increment(5);
    const b = new GCounter('b');
    b.increment(3);
    const bState = b.state();
    a.merge(bState);
    a.merge(bState);
    expect(a.value()).toBe(8);
  });

  it('should merge commutatively', () => {
    const a = new GCounter('a');
    a.increment(5);
    const b = new GCounter('b');
    b.increment(3);
    const a1 = a.clone();
    const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.value()).toBe(b1.value());
  });

  it('should compute delta since a state', () => {
    const a = new GCounter('a');
    a.increment(3);
    const snapshot = a.state();
    a.increment(2);
    const d = a.delta(snapshot);
    expect(d.entries['a']).toBe(5);
  });

  it('should list nodes', () => {
    const a = new GCounter('a');
    a.increment();
    const b = new GCounter('b');
    b.increment();
    a.merge(b.state());
    expect(a.nodes().sort()).toEqual(['a', 'b']);
    expect(a.nodeCount()).toBe(2);
  });

  it('should clone independently', () => {
    const a = new GCounter('a');
    a.increment(5);
    const cloned = a.clone();
    cloned.increment(3);
    expect(a.value()).toBe(5);
    expect(cloned.value()).toBe(8);
  });

  it('should serialize and deserialize', () => {
    const a = new GCounter('a');
    a.increment(7);
    const json = a.serialize();
    const restored = GCounter.deserialize('a', json);
    expect(restored.value()).toBe(7);
  });

  it('should reset to zero', () => {
    const c = new GCounter('a');
    c.increment(10);
    c.reset();
    expect(c.value()).toBe(0);
  });

  it('should create from state', () => {
    const state = { type: 'g-counter' as const, entries: { a: 3, b: 7 } };
    const c = GCounter.fromState('a', state);
    expect(c.value()).toBe(10);
  });

  it('should handle multi-node merge scenario', () => {
    const a = new GCounter('a');
    const b = new GCounter('b');
    const c = new GCounter('c');
    a.increment(2);
    b.increment(5);
    c.increment(1);
    a.merge(b.state());
    a.merge(c.state());
    expect(a.value()).toBe(8);
  });
});