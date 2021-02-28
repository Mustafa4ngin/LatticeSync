import {
  createCausalContext, advanceCausalContext, mergeCausalContexts,
  dominates, concurrent, MaxLattice, MinLattice, BoolOrLattice,
  SetUnionLattice, MapMaxLattice, generateId,
} from '../../src/core/types';

describe('CausalContext', () => {
  it('should create context', () => {
    const ctx = createCausalContext('a');
    expect(ctx.nodeId).toBe('a');
    expect(ctx.clock.get('a')).toBe(0);
  });

  it('should advance context', () => {
    const ctx = createCausalContext('a');
    const v = advanceCausalContext(ctx);
    expect(v).toBe(1);
  });

  it('should merge contexts', () => {
    const a = createCausalContext('a');
    advanceCausalContext(a);
    const b = createCausalContext('b');
    advanceCausalContext(b);
    advanceCausalContext(b);
    const merged = mergeCausalContexts(a, b);
    expect(merged.clock.get('a')).toBe(1);
    expect(merged.clock.get('b')).toBe(2);
  });

  it('should detect dominates', () => {
    const a = createCausalContext('a');
    advanceCausalContext(a);
    advanceCausalContext(a);
    const b = createCausalContext('b');
    b.clock.set('a', 1);
    expect(dominates(a, b)).toBe(true);
  });

  it('should detect concurrent', () => {
    const a = createCausalContext('a');
    advanceCausalContext(a);
    const b = createCausalContext('b');
    advanceCausalContext(b);
    expect(concurrent(a, b)).toBe(true);
  });
});

describe('Lattices', () => {
  it('MaxLattice join', () => {
    const l = new MaxLattice();
    expect(l.join(3, 7)).toBe(7);
    expect(l.bottom()).toBe(0);
    expect(l.leq(3, 7)).toBe(true);
  });

  it('MinLattice join', () => {
    const l = new MinLattice();
    expect(l.join(3, 7)).toBe(3);
    expect(l.leq(7, 3)).toBe(true);
  });

  it('BoolOrLattice join', () => {
    const l = new BoolOrLattice();
    expect(l.join(false, true)).toBe(true);
    expect(l.bottom()).toBe(false);
  });

  it('SetUnionLattice join', () => {
    const l = new SetUnionLattice<number>();
    const result = l.join(new Set([1, 2]), new Set([2, 3]));
    expect(result).toEqual(new Set([1, 2, 3]));
  });

  it('MapMaxLattice join', () => {
    const l = new MapMaxLattice<string>();
    const a = new Map([['x', 3], ['y', 1]]);
    const b = new Map([['x', 1], ['y', 5]]);
    const result = l.join(a, b);
    expect(result.get('x')).toBe(3);
    expect(result.get('y')).toBe(5);
  });
});

describe('generateId', () => {
  it('should generate 16-char string', () => {
    const id = generateId();
    expect(id.length).toBe(16);
  });

  it('should generate unique ids', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId()));
    expect(ids.size).toBe(100);
  });
});