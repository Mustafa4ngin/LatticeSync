import { LWWSet } from '../../src/sets/lww-set';

describe('LWWSet', () => {
  let wallTime: number;
  const fakeClock = () => wallTime;

  beforeEach(() => {
    wallTime = 1000;
  });

  it('should start empty', () => {
    const s = new LWWSet('a', { physicalClock: fakeClock });
    expect(s.size).toBe(0);
  });

  it('should add elements', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    expect(s.has('x')).toBe(true);
    expect(s.size).toBe(1);
  });

  it('should remove elements', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.remove('x');
    expect(s.has('x')).toBe(false);
    expect(s.size).toBe(0);
  });

  it('should support re-add after remove', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.remove('x');
    wallTime = 1004;
    s.add('x');
    expect(s.has('x')).toBe(true);
  });

  it('should use add-wins bias by default', () => {
    expect(new LWWSet('a').bias).toBe('add');
  });

  it('should list active elements only', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.add('y');
    wallTime = 1004;
    s.add('z');
    wallTime = 1005;
    s.remove('y');
    expect(s.elements().sort()).toEqual(['x', 'z']);
  });

  it('should list all entries with status', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.add('y');
    wallTime = 1004;
    s.remove('y');
    const entries = s.allEntries();
    expect(entries.length).toBe(2);
    const xEntry = entries.find(e => e.value === 'x');
    const yEntry = entries.find(e => e.value === 'y');
    expect(xEntry?.active).toBe(true);
    expect(yEntry?.active).toBe(false);
  });

  it('should merge two sets', () => {
    wallTime = 1001;
    const a = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    a.add('x');
    wallTime = 1003;
    const b = new LWWSet('b', { physicalClock: fakeClock });
    wallTime = 1004;
    b.add('y');
    a.merge(b.state());
    expect(a.has('x')).toBe(true);
    expect(a.has('y')).toBe(true);
  });

  it('should resolve last-writer-wins on merge', () => {
    wallTime = 1001;
    const a = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    a.add('x');

    wallTime = 1003;
    const b = new LWWSet('b', { physicalClock: fakeClock });
    wallTime = 1004;
    b.add('x');
    wallTime = 1005;
    b.remove('x');

    a.merge(b.state());
    expect(a.has('x')).toBe(false);
  });

  it('should return null when removing non-existent element', () => {
    const s = new LWWSet('a', { physicalClock: fakeClock });
    expect(s.remove('nonexistent')).toBeNull();
  });

  it('should compact removed entries', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.add('y');
    wallTime = 1004;
    s.remove('x');
    wallTime = 1005;
    s.remove('y');
    const removed = s.compact();
    expect(removed).toBe(2);
    expect(s.totalEntries()).toBe(0);
  });

  it('should clone independently', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    const c = s.clone();
    wallTime = 1003;
    c.add('y');
    expect(s.size).toBe(1);
    expect(c.size).toBe(2);
  });

  it('should serialize to JSON', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    const json = s.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('lww-set');
    expect(parsed.bias).toBe('add');
  });

  it('should handle multiple adds of same element', () => {
    wallTime = 1001;
    const s = new LWWSet('a', { physicalClock: fakeClock });
    wallTime = 1002;
    s.add('x');
    wallTime = 1003;
    s.add('x');
    expect(s.size).toBe(1);
    expect(s.totalEntries()).toBe(1);
  });
});