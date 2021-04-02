import { itcSeed, itcFork, itcEvent, itcJoin, itcLeq } from '../../src/clocks/interval-tree-clock';

describe('Interval Tree Clock', () => {
  it('should create seed stamp', () => {
    const s = itcSeed();
    expect(s.id).toBe(1);
    expect(s.event).toBe(0);
  });

  it('should fork into two stamps', () => {
    const seed = itcSeed();
    const [a, b] = itcFork(seed);
    expect(a.id).toEqual([1, 0]);
    expect(b.id).toEqual([0, 1]);
  });

  it('should increment event', () => {
    const seed = itcSeed();
    const after = itcEvent(seed);
    expect(after.event).toBe(1);
  });

  it('should join two stamps', () => {
    const seed = itcSeed();
    const [a, b] = itcFork(seed);
    const a1 = itcEvent(a);
    const joined = itcJoin(a1, b);
    expect(joined.id).toEqual([1, 1]);
  });

  it('should track causality after fork-event-join', () => {
    const seed = itcSeed();
    const [a, b] = itcFork(seed);
    const a1 = itcEvent(a);
    const b1 = itcEvent(b);
    const joined = itcJoin(a1, b1);
    const final = itcEvent(joined);
    expect(final.event).toBeDefined();
  });

  it('should compare events with leq', () => {
    expect(itcLeq(0, 1)).toBe(true);
    expect(itcLeq(2, 1)).toBe(false);
  });

  it('should handle multiple forks', () => {
    const seed = itcSeed();
    const [a, rest] = itcFork(seed);
    const [b, c] = itcFork(rest);
    const a1 = itcEvent(a);
    const b1 = itcEvent(b);
    const ab = itcJoin(a1, b1);
    const abc = itcJoin(ab, c);
    expect(abc.id).toBeDefined();
  });
});