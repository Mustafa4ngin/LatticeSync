import { VectorClock, CausalOrder } from '../../src/clocks/vector-clock';

describe('VectorClock', () => {
  it('should initialize with node entry at 0', () => {
    const vc = new VectorClock('a');
    expect(vc.get('a')).toBe(0);
    expect(vc.size).toBe(1);
  });

  it('should increment own counter', () => {
    const vc = new VectorClock('a');
    const v = vc.increment();
    expect(v).toBe(1);
    expect(vc.get('a')).toBe(1);
  });

  it('should return 0 for unknown nodes', () => {
    const vc = new VectorClock('a');
    expect(vc.get('unknown')).toBe(0);
  });

  it('should merge two clocks correctly', () => {
    const a = new VectorClock('a');
    a.increment(); a.increment();
    const b = new VectorClock('b');
    b.increment();
    const merged = a.merge(b);
    expect(merged.get('a')).toBe(2);
    expect(merged.get('b')).toBe(1);
  });

  it('should merge in place', () => {
    const a = new VectorClock('a');
    a.increment();
    const b = new VectorClock('b');
    b.increment(); b.increment();
    a.mergeInPlace(b);
    expect(a.get('a')).toBe(1);
    expect(a.get('b')).toBe(2);
  });

  it('should detect happens-before', () => {
    const a = new VectorClock('a');
    a.increment();
    const b = a.clone();
    b.increment();
    expect(a.happensBefore(b)).toBe(true);
    expect(b.happensAfter(a)).toBe(true);
  });

  it('should detect concurrent clocks', () => {
    const a = new VectorClock('a');
    a.increment();
    const b = new VectorClock('b');
    b.increment();
    expect(a.isConcurrent(b)).toBe(true);
  });

  it('should detect equal clocks', () => {
    const a = new VectorClock('a');
    a.increment();
    const b = new VectorClock('a', new Map([['a', 1]]));
    expect(a.isEqual(b)).toBe(true);
  });

  it('should compare correctly with CausalOrder enum', () => {
    const a = new VectorClock('a');
    a.increment();
    const b = a.clone();
    expect(a.compare(b)).toBe(CausalOrder.Equal);
    b.increment();
    expect(a.compare(b)).toBe(CausalOrder.Before);
    expect(b.compare(a)).toBe(CausalOrder.After);
  });

  it('should compute diff between clocks', () => {
    const a = new VectorClock('a', new Map([['a', 5], ['b', 3]]));
    const b = new VectorClock('b', new Map([['a', 2], ['b', 3]]));
    const diff = a.diff(b);
    expect(diff.get('a')).toBe(3);
    expect(diff.has('b')).toBe(false);
  });

  it('should compute delta since another clock', () => {
    const a = new VectorClock('a', new Map([['a', 5], ['b', 3], ['c', 7]]));
    const since = new VectorClock('b', new Map([['a', 5], ['b', 1], ['c', 4]]));
    const d = a.delta(since);
    expect(d.has('a')).toBe(false);
    expect(d.get('b')).toBe(3);
    expect(d.get('c')).toBe(7);
  });

  it('should calculate sum of all entries', () => {
    const vc = new VectorClock('a', new Map([['a', 3], ['b', 5], ['c', 2]]));
    expect(vc.sum()).toBe(10);
  });

  it('should calculate max entry', () => {
    const vc = new VectorClock('a', new Map([['a', 3], ['b', 7], ['c', 2]]));
    expect(vc.max()).toBe(7);
  });

  it('should prune inactive nodes', () => {
    const vc = new VectorClock('a', new Map([['a', 3], ['b', 5], ['c', 2]]));
    const pruned = vc.prune(new Set(['a', 'c']));
    expect(pruned.get('a')).toBe(3);
    expect(pruned.get('c')).toBe(2);
    expect(pruned.get('b')).toBe(0);
  });

  it('should intersect two clocks', () => {
    const a = new VectorClock('a', new Map([['a', 5], ['b', 3], ['c', 7]]));
    const b = new VectorClock('b', new Map([['a', 3], ['b', 6]]));
    const intersected = a.intersect(b);
    expect(intersected.get('a')).toBe(3);
    expect(intersected.get('b')).toBe(3);
    expect(intersected.get('c')).toBe(0);
  });

  it('should list all nodes', () => {
    const vc = new VectorClock('a', new Map([['a', 1], ['b', 2], ['c', 3]]));
    const nodes = vc.nodes();
    expect(nodes.sort()).toEqual(['a', 'b', 'c']);
  });

  it('should clone correctly', () => {
    const vc = new VectorClock('a');
    vc.increment();
    const cloned = vc.clone();
    cloned.increment();
    expect(vc.get('a')).toBe(1);
    expect(cloned.get('a')).toBe(2);
  });

  it('should serialize and deserialize', () => {
    const vc = new VectorClock('node-1', new Map([['node-1', 5], ['node-2', 3]]));
    const json = vc.serialize();
    const restored = VectorClock.deserialize(json);
    expect(restored.nodeId).toBe('node-1');
    expect(restored.get('node-1')).toBe(5);
    expect(restored.get('node-2')).toBe(3);
  });

  it('should create from state', () => {
    const state = { entries: { 'x': 10, 'y': 20 } };
    const vc = VectorClock.fromState('x', state);
    expect(vc.get('x')).toBe(10);
    expect(vc.get('y')).toBe(20);
  });

  it('should handle dominates correctly', () => {
    const a = new VectorClock('a', new Map([['a', 3], ['b', 2]]));
    const b = new VectorClock('b', new Map([['a', 3], ['b', 2]]));
    expect(a.dominates(b)).toBe(true);
    b.increment();
    expect(a.dominates(b)).toBe(false);
  });

  it('should handle descends correctly', () => {
    const a = new VectorClock('a', new Map([['a', 3], ['b', 2]]));
    const b = new VectorClock('b', new Map([['a', 2], ['b', 1]]));
    expect(a.descends(b)).toBe(true);
    expect(b.descends(a)).toBe(false);
  });

  it('should handle three-node concurrent scenario', () => {
    const a = new VectorClock('a'); a.increment();
    const b = new VectorClock('b'); b.increment();
    const c = new VectorClock('c'); c.increment();
    expect(a.isConcurrent(b)).toBe(true);
    expect(b.isConcurrent(c)).toBe(true);
    const ab = a.merge(b);
    expect(ab.dominates(a)).toBe(true);
    expect(ab.dominates(b)).toBe(true);
    expect(ab.isConcurrent(c)).toBe(true);
  });
});