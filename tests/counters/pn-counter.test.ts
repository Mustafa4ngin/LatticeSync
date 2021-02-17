import { PNCounter } from '../../src/counters/pn-counter';

describe('PNCounter', () => {
  it('should start at 0', () => {
    const c = new PNCounter('a');
    expect(c.value()).toBe(0);
  });

  it('should increment', () => {
    const c = new PNCounter('a');
    c.increment(5);
    expect(c.value()).toBe(5);
  });

  it('should decrement', () => {
    const c = new PNCounter('a');
    c.increment(10);
    c.decrement(3);
    expect(c.value()).toBe(7);
  });

  it('should go negative', () => {
    const c = new PNCounter('a');
    c.decrement(5);
    expect(c.value()).toBe(-5);
  });

  it('should reject non-positive amounts', () => {
    const c = new PNCounter('a');
    expect(() => c.increment(0)).toThrow();
    expect(() => c.decrement(-1)).toThrow();
  });

  it('should return positive and negative values', () => {
    const c = new PNCounter('a');
    c.increment(10);
    c.decrement(3);
    expect(c.positiveValue()).toBe(10);
    expect(c.negativeValue()).toBe(3);
  });

  it('should return local contribution', () => {
    const c = new PNCounter('a');
    c.increment(8);
    c.decrement(2);
    expect(c.localContribution()).toBe(6);
    expect(c.localPositive()).toBe(8);
    expect(c.localNegative()).toBe(2);
  });

  it('should return node contribution', () => {
    const a = new PNCounter('a');
    a.increment(5);
    const b = new PNCounter('b');
    b.increment(3);
    b.decrement(1);
    a.merge(b.state());
    expect(a.nodeContribution('a')).toBe(5);
    expect(a.nodeContribution('b')).toBe(2);
  });

  it('should merge correctly', () => {
    const a = new PNCounter('a');
    a.increment(10);
    a.decrement(2);
    const b = new PNCounter('b');
    b.increment(5);
    b.decrement(1);
    a.merge(b.state());
    expect(a.value()).toBe(12);
  });

  it('should merge commutatively', () => {
    const a = new PNCounter('a');
    a.increment(3);
    const b = new PNCounter('b');
    b.decrement(2);
    const a1 = a.clone();
    const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.value()).toBe(b1.value());
  });

  it('should merge idempotently', () => {
    const a = new PNCounter('a');
    a.increment(5);
    const b = new PNCounter('b');
    b.decrement(3);
    const bState = b.state();
    a.merge(bState);
    a.merge(bState);
    expect(a.value()).toBe(2);
  });

  it('should compute delta', () => {
    const c = new PNCounter('a');
    c.increment(5);
    const snapshot = c.state();
    c.increment(3);
    c.decrement(1);
    const d = c.delta(snapshot);
    expect(d.positive.entries['a']).toBe(8);
    expect(d.negative.entries['a']).toBe(1);
  });

  it('should calculate total operations', () => {
    const c = new PNCounter('a');
    c.increment(5);
    c.decrement(3);
    expect(c.totalOperations()).toBe(8);
  });

  it('should clone independently', () => {
    const c = new PNCounter('a');
    c.increment(5);
    const cloned = c.clone();
    cloned.decrement(2);
    expect(c.value()).toBe(5);
    expect(cloned.value()).toBe(3);
  });

  it('should serialize and deserialize', () => {
    const c = new PNCounter('a');
    c.increment(10);
    c.decrement(4);
    const json = c.serialize();
    const restored = PNCounter.deserialize('a', json);
    expect(restored.value()).toBe(6);
  });

  it('should reset to zero', () => {
    const c = new PNCounter('a');
    c.increment(10);
    c.decrement(3);
    c.reset();
    expect(c.value()).toBe(0);
  });
});