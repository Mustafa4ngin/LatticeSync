import { ORMap } from '../../src/maps/or-map';

describe('ORMap', () => {
  it('should start empty', () => {
    const m = new ORMap('a');
    expect(m.size).toBe(0);
  });

  it('should set and get values', () => {
    const m = new ORMap<number>('a');
    m.set('x', 42);
    expect(m.get('x')).toBe(42);
    expect(m.size).toBe(1);
  });

  it('should overwrite values (replacing old tags)', () => {
    const m = new ORMap<string>('a');
    m.set('k', 'v1');
    m.set('k', 'v2');
    expect(m.get('k')).toBe('v2');
    expect(m.size).toBe(1);
  });

  it('should check membership', () => {
    const m = new ORMap('a');
    m.set('k', 'v');
    expect(m.has('k')).toBe(true);
    expect(m.has('missing')).toBe(false);
  });

  it('should delete entries', () => {
    const m = new ORMap('a');
    m.set('k', 'v');
    expect(m.delete('k')).toBe(1);
    expect(m.has('k')).toBe(false);
  });

  it('should return 0 for deleting non-existent key', () => {
    const m = new ORMap('a');
    expect(m.delete('missing')).toBe(0);
  });

  it('should return keys and values', () => {
    const m = new ORMap<number>('a');
    m.set('x', 1);
    m.set('y', 2);
    expect(m.keys().sort()).toEqual(['x', 'y']);
    expect(m.values().sort()).toEqual([1, 2]);
  });

  it('should return entries', () => {
    const m = new ORMap<number>('a');
    m.set('a', 1);
    m.set('b', 2);
    const e = m.entries().sort();
    expect(e).toEqual([['a', 1], ['b', 2]]);
  });

  it('should merge two maps', () => {
    const a = new ORMap<number>('a');
    a.set('x', 1);
    const b = new ORMap<number>('b');
    b.set('y', 2);
    a.merge(b.state());
    expect(a.get('x')).toBe(1);
    expect(a.get('y')).toBe(2);
  });

  it('should handle concurrent set on same key (add-wins)', () => {
    const a = new ORMap<string>('a');
    a.set('k', 'from-a');
    const b = new ORMap<string>('b');
    b.set('k', 'from-b');
    a.merge(b.state());
    expect(a.has('k')).toBe(true);
    const allVals = a.getAll('k');
    expect(allVals.length).toBeGreaterThanOrEqual(1);
  });

  it('should handle add after remote delete', () => {
    const a = new ORMap<string>('a');
    a.set('k', 'v1');
    const aState = a.state();
    const b = new ORMap<string>('b');
    b.merge(aState);
    b.delete('k');
    a.set('k', 'v2');
    a.merge(b.state());
    expect(a.has('k')).toBe(true);
  });

  it('should compact empty entries', () => {
    const m = new ORMap('a');
    m.set('x', 'v');
    m.set('y', 'v');
    m.delete('x');
    m.delete('y');
    const removed = m.compact();
    expect(removed).toBe(2);
  });

  it('should track tag and tombstone counts', () => {
    const m = new ORMap('a');
    m.set('x', 'v');
    expect(m.tagCount()).toBe(1);
    m.delete('x');
    expect(m.tombstoneCount()).toBeGreaterThan(0);
  });

  it('should clone independently', () => {
    const m = new ORMap<number>('a');
    m.set('k', 1);
    const c = m.clone();
    c.set('k', 2);
    expect(m.get('k')).toBe(1);
    expect(c.get('k')).toBe(2);
  });

  it('should serialize to JSON', () => {
    const m = new ORMap('a');
    m.set('k', 'v');
    const json = m.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('or-map');
  });

  it('should support re-add after delete', () => {
    const m = new ORMap<string>('a');
    m.set('k', 'v1');
    m.delete('k');
    m.set('k', 'v2');
    expect(m.has('k')).toBe(true);
    expect(m.get('k')).toBe('v2');
  });

  it('should handle many entries', () => {
    const m = new ORMap<number>('a');
    for (let i = 0; i < 100; i++) m.set(`key-${i}`, i);
    expect(m.size).toBe(100);
    for (let i = 0; i < 50; i++) m.delete(`key-${i}`);
    expect(m.size).toBe(50);
  });
});