import { LWWMap } from '../../src/maps/lww-map';

describe('LWWMap', () => {
  let wallTime: number;
  const fakeClock = () => wallTime;

  beforeEach(() => { wallTime = 1000; });

  it('should start empty', () => {
    const m = new LWWMap('a', { physicalClock: fakeClock });
    expect(m.size).toBe(0);
  });

  it('should set and get values', () => {
    wallTime = 1001;
    const m = new LWWMap<number>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('x', 42);
    expect(m.get('x')).toBe(42);
    expect(m.size).toBe(1);
  });

  it('should overwrite values', () => {
    wallTime = 1001;
    const m = new LWWMap<string>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 'v1');
    wallTime = 1003;
    m.set('k', 'v2');
    expect(m.get('k')).toBe('v2');
    expect(m.size).toBe(1);
  });

  it('should check membership', () => {
    wallTime = 1001;
    const m = new LWWMap('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 'v');
    expect(m.has('k')).toBe(true);
    expect(m.has('missing')).toBe(false);
  });

  it('should delete entries', () => {
    wallTime = 1001;
    const m = new LWWMap('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 'v');
    wallTime = 1003;
    expect(m.delete('k')).toBe(true);
    expect(m.has('k')).toBe(false);
    expect(m.size).toBe(0);
  });

  it('should return false deleting non-existent key', () => {
    const m = new LWWMap('a', { physicalClock: fakeClock });
    expect(m.delete('missing')).toBe(false);
  });

  it('should return keys, values, entries', () => {
    wallTime = 1001;
    const m = new LWWMap<number>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('a', 1);
    wallTime = 1003;
    m.set('b', 2);
    expect(m.keys().sort()).toEqual(['a', 'b']);
    expect(m.values().sort()).toEqual([1, 2]);
    expect(m.entries().sort()).toEqual([['a', 1], ['b', 2]]);
  });

  it('should merge two maps', () => {
    wallTime = 1001;
    const a = new LWWMap<number>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    a.set('x', 1);
    wallTime = 1003;
    const b = new LWWMap<number>('b', { physicalClock: fakeClock });
    wallTime = 1004;
    b.set('y', 2);
    a.merge(b.state());
    expect(a.get('x')).toBe(1);
    expect(a.get('y')).toBe(2);
  });

  it('should resolve conflicts with LWW on merge', () => {
    wallTime = 1001;
    const a = new LWWMap<string>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    a.set('k', 'from-a');
    wallTime = 1003;
    const b = new LWWMap<string>('b', { physicalClock: fakeClock });
    wallTime = 1004;
    b.set('k', 'from-b');
    a.merge(b.state());
    expect(a.get('k')).toBe('from-b');
  });

  it('should handle delete-wins on merge when delete is newer', () => {
    wallTime = 1001;
    const a = new LWWMap<string>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    a.set('k', 'val');
    wallTime = 1003;
    const b = new LWWMap<string>('b', { physicalClock: fakeClock });
    wallTime = 1004;
    b.set('k', 'val');
    wallTime = 1005;
    b.delete('k');
    a.merge(b.state());
    expect(a.has('k')).toBe(false);
  });

  it('should compute delta since snapshot', () => {
    wallTime = 1001;
    const m = new LWWMap<number>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('x', 1);
    const snap = m.state();
    wallTime = 1003;
    m.set('y', 2);
    wallTime = 1004;
    m.set('x', 10);
    const d = m.delta(snap);
    expect(d.entries['y']).toBeDefined();
    expect(d.entries['x'].value).toBe(10);
  });

  it('should compact removed entries', () => {
    wallTime = 1001;
    const m = new LWWMap('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('x', 'v');
    wallTime = 1003;
    m.set('y', 'v');
    wallTime = 1004;
    m.delete('x');
    wallTime = 1005;
    m.delete('y');
    const removed = m.compact();
    expect(removed).toBe(2);
    expect(m.totalEntries()).toBe(0);
  });

  it('should clone independently', () => {
    wallTime = 1001;
    const m = new LWWMap<number>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 1);
    const c = m.clone();
    wallTime = 1003;
    c.set('k', 2);
    expect(m.get('k')).toBe(1);
    expect(c.get('k')).toBe(2);
  });

  it('should serialize to JSON', () => {
    wallTime = 1001;
    const m = new LWWMap('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 'v');
    const json = m.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('lww-map');
  });

  it('should return undefined for missing keys', () => {
    const m = new LWWMap('a', { physicalClock: fakeClock });
    expect(m.get('nope')).toBeUndefined();
  });

  it('should handle re-add after delete', () => {
    wallTime = 1001;
    const m = new LWWMap<string>('a', { physicalClock: fakeClock });
    wallTime = 1002;
    m.set('k', 'v1');
    wallTime = 1003;
    m.delete('k');
    wallTime = 1004;
    m.set('k', 'v2');
    expect(m.has('k')).toBe(true);
    expect(m.get('k')).toBe('v2');
  });
});