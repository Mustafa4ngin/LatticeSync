import { ORSet } from '../../src/sets/or-set';

describe('ORSet', () => {
  it('should start empty', () => {
    const s = new ORSet('a');
    expect(s.size).toBe(0);
    expect(s.elements()).toEqual([]);
  });

  it('should add elements with unique tags', () => {
    const s = new ORSet('a');
    const t1 = s.add('x');
    const t2 = s.add('y');
    expect(t1).not.toBe(t2);
    expect(s.size).toBe(2);
  });

  it('should allow duplicate values with different tags', () => {
    const s = new ORSet('a');
    s.add('x');
    s.add('x');
    expect(s.size).toBe(1);
    expect(s.tagCount()).toBe(2);
  });

  it('should remove all tags of a value', () => {
    const s = new ORSet('a');
    s.add('x');
    s.add('x');
    const removed = s.remove('x');
    expect(removed).toBe(2);
    expect(s.has('x')).toBe(false);
  });

  it('should support add-remove-add pattern', () => {
    const s = new ORSet('a');
    s.add('x');
    s.remove('x');
    s.add('x');
    expect(s.has('x')).toBe(true);
  });

  it('should return tags for a value', () => {
    const s = new ORSet('a');
    s.add('x');
    s.add('x');
    expect(s.tags('x').length).toBe(2);
  });

  it('should merge with add-wins semantics', () => {
    const a = new ORSet('a');
    a.add('x');
    const b = new ORSet('b');
    b.add('x');
    b.remove('x');
    b.add('x');
    a.merge(b.state());
    expect(a.has('x')).toBe(true);
  });

  it('should handle concurrent add-remove', () => {
    const a = new ORSet('a');
    a.add('x');
    const aState = a.state();
    const b = new ORSet('b');
    b.merge(aState);
    b.remove('x');
    a.add('x');
    a.merge(b.state());
    expect(a.has('x')).toBe(true);
  });

  it('should merge commutatively', () => {
    const a = new ORSet('a');
    a.add('x'); a.add('y');
    const b = new ORSet('b');
    b.add('y'); b.add('z');
    const a1 = a.clone(); const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.elements().sort()).toEqual(b1.elements().sort());
  });

  it('should compute delta since snapshot', () => {
    const s = new ORSet('a');
    s.add('x');
    const snap = s.state();
    s.add('y');
    s.remove('x');
    const d = s.delta(snap);
    expect(d.entries.length).toBe(1);
    expect(d.tombstones.length).toBeGreaterThan(0);
  });

  it('should compact tombstones', () => {
    const s = new ORSet('a');
    s.add('x');
    s.add('y');
    s.remove('x');
    s.remove('y');
    const removed = s.compact();
    expect(removed).toBeGreaterThan(0);
    expect(s.tombstoneCount()).toBe(0);
  });

  it('should track tombstone count', () => {
    const s = new ORSet('a');
    s.add('x');
    s.remove('x');
    expect(s.tombstoneCount()).toBeGreaterThan(0);
  });

  it('should clone independently', () => {
    const s = new ORSet('a');
    s.add('x');
    const c = s.clone();
    c.add('y');
    expect(s.size).toBe(1);
    expect(c.size).toBe(2);
  });

  it('should serialize to JSON', () => {
    const s = new ORSet('a');
    s.add('x');
    const json = s.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('or-set');
    expect(parsed.entries.length).toBe(1);
  });

  it('should handle large number of operations', () => {
    const s = new ORSet<number>('a');
    for (let i = 0; i < 100; i++) s.add(i);
    expect(s.size).toBe(100);
    for (let i = 0; i < 50; i++) s.remove(i);
    expect(s.size).toBe(50);
  });

  it('should return 0 for removing non-existent value', () => {
    const s = new ORSet('a');
    expect(s.remove('nonexistent')).toBe(0);
  });
});