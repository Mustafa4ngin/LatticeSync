import { StateVector } from '../../src/core/state-vector';

describe('StateVector', () => {
  it('should track node versions', () => {
    const sv = new StateVector();
    sv.set('a', 5);
    sv.set('b', 3);
    expect(sv.get('a')).toBe(5);
    expect(sv.get('b')).toBe(3);
    expect(sv.get('c')).toBe(0);
  });

  it('should advance versions', () => {
    const sv = new StateVector();
    expect(sv.advance('a')).toBe(1);
    expect(sv.advance('a')).toBe(2);
    expect(sv.advance('a')).toBe(3);
  });

  it('should merge two state vectors', () => {
    const a = new StateVector(new Map([['x', 5], ['y', 3]]));
    const b = new StateVector(new Map([['x', 3], ['y', 7], ['z', 2]]));
    const merged = a.merge(b);
    expect(merged.get('x')).toBe(5);
    expect(merged.get('y')).toBe(7);
    expect(merged.get('z')).toBe(2);
  });

  it('should compute diff', () => {
    const a = new StateVector(new Map([['x', 10], ['y', 5]]));
    const b = new StateVector(new Map([['x', 7], ['y', 5]]));
    const diff = a.diff(b);
    expect(diff.get('x')).toBe(3);
    expect(diff.has('y')).toBe(false);
  });

  it('should find missing entries', () => {
    const local = new StateVector(new Map([['a', 3]]));
    const remote = new StateVector(new Map([['a', 7], ['b', 5]]));
    const missing = local.missingFrom(remote);
    expect(missing.get('a')).toEqual([4, 7]);
    expect(missing.get('b')).toEqual([1, 5]);
  });

  it('should check dominance', () => {
    const a = new StateVector(new Map([['x', 10], ['y', 5]]));
    const b = new StateVector(new Map([['x', 7], ['y', 3]]));
    expect(a.dominates(b)).toBe(true);
    expect(b.dominates(a)).toBe(false);
  });

  it('should check equality', () => {
    const a = new StateVector(new Map([['x', 5]]));
    const b = new StateVector(new Map([['x', 5]]));
    expect(a.isEqual(b)).toBe(true);
  });

  it('should serialize to and from record', () => {
    const sv = new StateVector(new Map([['a', 5], ['b', 3]]));
    const record = sv.toRecord();
    const restored = StateVector.fromRecord(record);
    expect(restored.get('a')).toBe(5);
    expect(restored.get('b')).toBe(3);
  });

  it('should clone independently', () => {
    const sv = new StateVector(new Map([['a', 5]]));
    const cloned = sv.clone();
    cloned.set('a', 10);
    expect(sv.get('a')).toBe(5);
  });

  it('should report sum, nodes, size', () => {
    const sv = new StateVector(new Map([['a', 5], ['b', 3], ['c', 2]]));
    expect(sv.sum()).toBe(10);
    expect(sv.nodes()).toHaveLength(3);
    expect(sv.size).toBe(3);
  });
});