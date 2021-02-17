import { LWWRegister } from '../../src/registers/lww-register';

describe('LWWRegister', () => {
  let wallTime: number;
  const fakeClock = () => wallTime;

  beforeEach(() => {
    wallTime = 1000;
  });

  it('should initialize with value', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 42, { physicalClock: fakeClock });
    expect(r.value()).toBe(42);
  });

  it('should set new value', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 0, { physicalClock: fakeClock });
    wallTime = 1002;
    r.set(100);
    expect(r.value()).toBe(100);
  });

  it('should return timestamp on set', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 0, { physicalClock: fakeClock });
    wallTime = 1002;
    const ts = r.set(42);
    expect(ts.wallClock).toBe(1002);
  });

  it('should merge with newer remote', () => {
    wallTime = 1001;
    const a = new LWWRegister('a', 'old', { physicalClock: fakeClock });
    wallTime = 1002;
    const b = new LWWRegister('b', 'new', { physicalClock: fakeClock });
    wallTime = 1003;
    b.set('newest');
    const merged = a.merge(b.state());
    expect(merged).toBe(true);
    expect(a.value()).toBe('newest');
  });

  it('should not merge with older remote', () => {
    wallTime = 1005;
    const a = new LWWRegister('a', 'local', { physicalClock: fakeClock });
    wallTime = 1006;
    a.set('local-newer');
    wallTime = 1001;
    const b = new LWWRegister('b', 'remote', { physicalClock: fakeClock });
    const merged = a.merge(b.state());
    expect(merged).toBe(false);
    expect(a.value()).toBe('local-newer');
  });

  it('should track history', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 'v1', { physicalClock: fakeClock });
    wallTime = 1002;
    r.set('v2');
    wallTime = 1003;
    r.set('v3');
    expect(r.historyLength()).toBe(3);
    expect(r.history()[0].value).toBe('v1');
    expect(r.history()[2].value).toBe('v3');
  });

  it('should limit history size', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 0, { physicalClock: fakeClock, maxHistory: 3 });
    for (let i = 1; i <= 10; i++) {
      wallTime = 1001 + i;
      r.set(i);
    }
    expect(r.historyLength()).toBe(3);
  });

  it('should report last writer', () => {
    wallTime = 1001;
    const a = new LWWRegister('a', 'x', { physicalClock: fakeClock });
    expect(a.lastWriter()).toBe('a');
  });

  it('should report age', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 0, { physicalClock: fakeClock });
    const age = r.age(2001);
    expect(age).toBe(1000);
  });

  it('should clone independently', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', 'original', { physicalClock: fakeClock });
    const c = r.clone();
    wallTime = 1002;
    c.set('modified');
    expect(r.value()).toBe('original');
    expect(c.value()).toBe('modified');
  });

  it('should serialize to JSON', () => {
    wallTime = 1001;
    const r = new LWWRegister('a', { key: 'val' }, { physicalClock: fakeClock });
    const json = r.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.type).toBe('lww-register');
    expect(parsed.value).toEqual({ key: 'val' });
  });

  it('should merge history from remote', () => {
    wallTime = 1001;
    const a = new LWWRegister('a', 'v1', { physicalClock: fakeClock });
    wallTime = 1002;
    const b = new LWWRegister('b', 'v2', { physicalClock: fakeClock });
    wallTime = 1003;
    b.set('v3');
    a.merge(b.state());
    expect(a.historyLength()).toBeGreaterThanOrEqual(2);
  });

  it('should handle string values', () => {
    wallTime = 1001;
    const r = new LWWRegister<string>('a', '', { physicalClock: fakeClock });
    wallTime = 1002;
    r.set('hello');
    expect(r.value()).toBe('hello');
  });

  it('should handle object values', () => {
    wallTime = 1001;
    const r = new LWWRegister<Record<string, number>>('a', {}, { physicalClock: fakeClock });
    wallTime = 1002;
    r.set({ x: 1, y: 2 });
    expect(r.value()).toEqual({ x: 1, y: 2 });
  });
});