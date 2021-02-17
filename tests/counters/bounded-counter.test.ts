import { BoundedCounter } from '../../src/counters/bounded-counter';
import { BoundaryExceededError } from '../../src/core/errors';

describe('BoundedCounter', () => {
  it('should start at 0', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0 });
    expect(c.value()).toBe(0);
  });

  it('should increment within bounds', () => {
    const c = new BoundedCounter('a', { upper: 10, lower: 0, initialQuota: 10 });
    c.increment(5);
    expect(c.value()).toBe(5);
  });

  it('should throw on upper bound exceeded', () => {
    const c = new BoundedCounter('a', { upper: 5, lower: 0, initialQuota: 10 });
    c.increment(5);
    expect(() => c.increment(1)).toThrow(BoundaryExceededError);
  });

  it('should throw on lower bound exceeded', () => {
    const c = new BoundedCounter('a', { upper: 10, lower: 0, initialQuota: 10 });
    expect(() => c.decrement(1)).toThrow(BoundaryExceededError);
  });

  it('should decrement within bounds', () => {
    const c = new BoundedCounter('a', { upper: 10, lower: 0, initialQuota: 10 });
    c.increment(5);
    c.decrement(3);
    expect(c.value()).toBe(2);
  });

  it('should work without bounds', () => {
    const c = new BoundedCounter('a');
    c.increment(1000);
    c.decrement(2000);
    expect(c.value()).toBe(-1000);
  });

  it('should transfer quota between nodes', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 50 });
    c.transferQuota('b', 20);
    expect(c.localQuota()).toBe(30);
    expect(c.transferCount()).toBe(1);
  });

  it('should throw on insufficient quota transfer', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 10 });
    expect(() => c.transferQuota('b', 20)).toThrow(BoundaryExceededError);
  });

  it('should report within bounds correctly', () => {
    const c = new BoundedCounter('a', { upper: 10, lower: 0, initialQuota: 10 });
    expect(c.withinBounds()).toBe(true);
    c.increment(5);
    expect(c.withinBounds()).toBe(true);
  });

  it('should calculate distance to bounds', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 100 });
    c.increment(30);
    expect(c.distanceToBound('upper')).toBe(70);
    expect(c.distanceToBound('lower')).toBe(30);
  });

  it('should return null for absent bounds', () => {
    const c = new BoundedCounter('a');
    expect(c.distanceToBound('upper')).toBeNull();
    expect(c.distanceToBound('lower')).toBeNull();
  });

  it('should merge two bounded counters', () => {
    const a = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 50 });
    const b = new BoundedCounter('b', { upper: 100, lower: 0, initialQuota: 50 });
    a.increment(10);
    b.increment(20);
    a.merge(b.state());
    expect(a.value()).toBe(30);
  });

  it('should get and set bounds', () => {
    const c = new BoundedCounter('a');
    expect(c.bounds()).toEqual({ upper: null, lower: null });
    c.setBounds(100, -50);
    expect(c.bounds()).toEqual({ upper: 100, lower: -50 });
  });

  it('should clone independently', () => {
    const c = new BoundedCounter('a', { upper: 50, lower: 0, initialQuota: 50 });
    c.increment(10);
    const cloned = c.clone();
    cloned.increment(5);
    expect(c.value()).toBe(10);
    expect(cloned.value()).toBe(15);
  });

  it('should serialize to JSON', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 50 });
    c.increment(5);
    const json = c.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('bounded-counter');
    expect(parsed.upperBound).toBe(100);
    expect(parsed.lowerBound).toBe(0);
  });

  it('should calculate total quota', () => {
    const c = new BoundedCounter('a', { upper: 100, lower: 0, initialQuota: 50 });
    c.transferQuota('b', 20);
    expect(c.totalQuota()).toBe(50);
  });
});