import { VersionVector } from '../../src/core/version';
import { createVersionStamp, incrementVersion, compareVersions } from '../../src/core/version';

describe('VersionVector', () => {
  it('should start at 0', () => {
    const vv = new VersionVector();
    expect(vv.get('a')).toBe(0);
  });

  it('should increment', () => {
    const vv = new VersionVector();
    expect(vv.increment('a')).toBe(1);
    expect(vv.get('a')).toBe(1);
  });

  it('should merge', () => {
    const a = new VersionVector(new Map([['a', 3]]));
    const b = new VersionVector(new Map([['a', 1], ['b', 5]]));
    a.merge(b);
    expect(a.get('a')).toBe(3);
    expect(a.get('b')).toBe(5);
  });

  it('should check dominates', () => {
    const a = new VersionVector(new Map([['x', 3], ['y', 2]]));
    const b = new VersionVector(new Map([['x', 2], ['y', 1]]));
    expect(a.dominates(b)).toBe(true);
    expect(b.dominates(a)).toBe(false);
  });

  it('should check equals', () => {
    const a = new VersionVector(new Map([['x', 1]]));
    const b = new VersionVector(new Map([['x', 1]]));
    expect(a.equals(b)).toBe(true);
  });

  it('should detect concurrent', () => {
    const a = new VersionVector(new Map([['a', 2]]));
    const b = new VersionVector(new Map([['b', 2]]));
    expect(a.concurrent(b)).toBe(true);
  });

  it('should detect descends', () => {
    const a = new VersionVector(new Map([['x', 3]]));
    const b = new VersionVector(new Map([['x', 1]]));
    expect(a.descends(b)).toBe(true);
  });

  it('should clone', () => {
    const a = new VersionVector(new Map([['x', 5]]));
    const b = a.clone();
    b.increment('x');
    expect(a.get('x')).toBe(5);
    expect(b.get('x')).toBe(6);
  });

  it('should calculate sum', () => {
    const vv = new VersionVector(new Map([['a', 3], ['b', 7]]));
    expect(vv.sum()).toBe(10);
  });

  it('should list nodes', () => {
    const vv = new VersionVector(new Map([['a', 1], ['b', 2]]));
    expect(vv.nodes().sort()).toEqual(['a', 'b']);
  });
});

describe('VersionStamp', () => {
  it('should create stamp', () => {
    const stamp = createVersionStamp('node-1');
    expect(stamp.nodeId).toBe('node-1');
    expect(stamp.counter).toBe(0);
  });

  it('should increment stamp', () => {
    const stamp = createVersionStamp('node-1');
    const next = incrementVersion(stamp);
    expect(next.counter).toBe(1);
  });

  it('should compare stamps by counter', () => {
    const a = { nodeId: 'a', counter: 1, wallClock: 100 };
    const b = { nodeId: 'b', counter: 2, wallClock: 100 };
    expect(compareVersions(a, b)).toBeLessThan(0);
  });

  it('should compare stamps by wall clock on tie', () => {
    const a = { nodeId: 'a', counter: 1, wallClock: 100 };
    const b = { nodeId: 'a', counter: 1, wallClock: 200 };
    expect(compareVersions(a, b)).toBeLessThan(0);
  });

  it('should compare stamps by node id on full tie', () => {
    const a = { nodeId: 'a', counter: 1, wallClock: 100 };
    const b = { nodeId: 'b', counter: 1, wallClock: 100 };
    expect(compareVersions(a, b)).toBeLessThan(0);
  });
});