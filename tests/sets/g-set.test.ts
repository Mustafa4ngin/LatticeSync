import { GSet } from '../../src/sets/g-set';

describe('GSet', () => {
  it('should start empty', () => {
    const s = new GSet('a');
    expect(s.size).toBe(0);
    expect(s.elements()).toEqual([]);
  });

  it('should add elements', () => {
    const s = new GSet('a');
    expect(s.add('x')).toBe(true);
    expect(s.add('y')).toBe(true);
    expect(s.size).toBe(2);
  });

  it('should return false on duplicate add', () => {
    const s = new GSet('a');
    s.add('x');
    expect(s.add('x')).toBe(false);
    expect(s.size).toBe(1);
  });

  it('should check membership', () => {
    const s = new GSet('a');
    s.add('x');
    expect(s.has('x')).toBe(true);
    expect(s.has('y')).toBe(false);
  });

  it('should merge two sets', () => {
    const a = new GSet('a');
    a.add('x'); a.add('y');
    const b = new GSet('b');
    b.add('y'); b.add('z');
    a.merge(b.state());
    expect(a.size).toBe(3);
    expect(a.has('z')).toBe(true);
  });

  it('should merge commutatively', () => {
    const a = new GSet('a');
    a.add('1');
    const b = new GSet('b');
    b.add('2');
    const a1 = a.clone(); const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.elements().sort()).toEqual(b1.elements().sort());
  });

  it('should merge idempotently', () => {
    const a = new GSet('a');
    a.add('x');
    const b = new GSet('b');
    b.add('y');
    const bState = b.state();
    a.merge(bState);
    a.merge(bState);
    expect(a.size).toBe(2);
  });

  it('should compute delta', () => {
    const s = new GSet('a');
    s.add('x');
    const snap = s.state();
    s.add('y');
    s.add('z');
    const d = s.delta(snap);
    expect(d.elements.sort()).toEqual(['y', 'z']);
  });

  it('should compute union', () => {
    const a = new GSet('a');
    a.add('1'); a.add('2');
    const b = new GSet('b');
    b.add('2'); b.add('3');
    const u = a.union(b);
    expect(u.size).toBe(3);
  });

  it('should check subset', () => {
    const a = new GSet('a');
    a.add('x');
    const b = new GSet('b');
    b.add('x'); b.add('y');
    expect(a.isSubsetOf(b)).toBe(true);
    expect(b.isSubsetOf(a)).toBe(false);
  });

  it('should compute intersection', () => {
    const a = new GSet('a');
    a.add('x'); a.add('y');
    const b = new GSet('b');
    b.add('y'); b.add('z');
    expect(a.intersection(b)).toEqual(['y']);
  });

  it('should compute difference', () => {
    const a = new GSet('a');
    a.add('x'); a.add('y');
    const b = new GSet('b');
    b.add('y');
    expect(a.difference(b)).toEqual(['x']);
  });

  it('should clone independently', () => {
    const s = new GSet('a');
    s.add('x');
    const c = s.clone();
    c.add('y');
    expect(s.size).toBe(1);
    expect(c.size).toBe(2);
  });

  it('should serialize and deserialize', () => {
    const s = new GSet('a');
    s.add('x'); s.add('y');
    const json = s.serialize();
    const restored = GSet.deserialize('a', json);
    expect(restored.size).toBe(2);
    expect(restored.has('x')).toBe(true);
  });
});