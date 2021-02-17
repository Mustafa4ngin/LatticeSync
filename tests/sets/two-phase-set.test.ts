import { TwoPhaseSet } from '../../src/sets/two-phase-set';

describe('TwoPhaseSet', () => {
  it('should start empty', () => {
    const s = new TwoPhaseSet('a');
    expect(s.size).toBe(0);
  });

  it('should add elements', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    expect(s.has('x')).toBe(true);
    expect(s.size).toBe(1);
  });

  it('should remove elements', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    s.remove('x');
    expect(s.has('x')).toBe(false);
    expect(s.size).toBe(0);
  });

  it('should not allow re-adding removed elements', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    s.remove('x');
    expect(() => s.add('x')).toThrow();
  });

  it('should not remove non-existent elements', () => {
    const s = new TwoPhaseSet('a');
    expect(() => s.remove('x')).toThrow();
  });

  it('should track tombstones', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    s.remove('x');
    expect(s.wasRemoved('x')).toBe(true);
    expect(s.wasEverAdded('x')).toBe(true);
    expect(s.tombstoneCount()).toBe(1);
  });

  it('should return active elements only', () => {
    const s = new TwoPhaseSet('a');
    s.add('x'); s.add('y'); s.add('z');
    s.remove('y');
    expect(s.elements().sort()).toEqual(['x', 'z']);
  });

  it('should merge two sets', () => {
    const a = new TwoPhaseSet('a');
    a.add('x'); a.add('y');
    const b = new TwoPhaseSet('b');
    b.add('y'); b.add('z');
    b.remove('y');
    a.merge(b.state());
    expect(a.has('x')).toBe(true);
    expect(a.has('y')).toBe(false);
    expect(a.has('z')).toBe(true);
  });

  it('should merge commutatively', () => {
    const a = new TwoPhaseSet('a');
    a.add('x');
    const b = new TwoPhaseSet('b');
    b.add('x'); b.remove('x');
    const a1 = a.clone();
    const b1 = b.clone();
    a1.merge(b.state());
    b1.merge(a.state());
    expect(a1.has('x')).toBe(b1.has('x'));
  });

  it('should compute delta', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    const snap = s.state();
    s.add('y');
    s.remove('x');
    const d = s.delta(snap);
    expect(d.added.elements).toContain('y');
    expect(d.removed.elements).toContain('x');
  });

  it('should clone independently', () => {
    const s = new TwoPhaseSet('a');
    s.add('x');
    const c = s.clone();
    c.add('y');
    expect(s.size).toBe(1);
    expect(c.size).toBe(2);
  });

  it('should serialize and deserialize', () => {
    const s = new TwoPhaseSet('a');
    s.add('x'); s.add('y');
    s.remove('y');
    const json = s.serialize();
    const restored = TwoPhaseSet.deserialize('a', json);
    expect(restored.has('x')).toBe(true);
    expect(restored.has('y')).toBe(false);
  });

  it('remove wins over concurrent add after merge', () => {
    const a = new TwoPhaseSet('a');
    a.add('x');
    const b = new TwoPhaseSet('b');
    b.add('x');
    b.remove('x');
    a.merge(b.state());
    expect(a.has('x')).toBe(false);
  });
});