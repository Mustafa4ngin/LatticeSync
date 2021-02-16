import { HybridLogicalClock, HLCTimestamp } from '../../src/clocks/hlc';

describe('HybridLogicalClock', () => {
  let wallTime: number;
  const fakeClock = () => wallTime;

  beforeEach(() => {
    wallTime = 1000;
  });

  it('should generate a timestamp', () => {
    wallTime = 1000;
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    wallTime = 1001;
    const ts = hlc.now();
    expect(ts.wallClock).toBe(1001);
    expect(ts.logical).toBe(0);
    expect(ts.nodeId).toBe('a');
  });

  it('should increment logical counter on same wall time', () => {
    wallTime = 1000;
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    wallTime = 1001;
    const ts1 = hlc.now();
    const ts2 = hlc.now();
    expect(ts2.wallClock).toBe(1001);
    expect(ts2.logical).toBe(1);
    expect(HybridLogicalClock.happensBefore(ts1, ts2)).toBe(true);
  });

  it('should reset logical counter when wall time advances', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    hlc.now();
    hlc.now();
    wallTime = 2000;
    const ts = hlc.now();
    expect(ts.wallClock).toBe(2000);
    expect(ts.logical).toBe(0);
  });

  it('should receive remote timestamp and advance', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    const remote: HLCTimestamp = { wallClock: 1500, logical: 3, nodeId: 'b' };
    wallTime = 1200;
    const ts = hlc.receive(remote);
    expect(ts.wallClock).toBe(1500);
    expect(ts.logical).toBe(4);
  });

  it('should take max of local and remote wall clock', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    hlc.now();
    wallTime = 900;
    const remote: HLCTimestamp = { wallClock: 800, logical: 5, nodeId: 'b' };
    const ts = hlc.receive(remote);
    expect(ts.wallClock).toBe(1000);
  });

  it('should throw on excessive clock drift', () => {
    const hlc = new HybridLogicalClock('a', {
      physicalClock: fakeClock,
      maxDrift: 100,
    });
    const remote: HLCTimestamp = { wallClock: 5000, logical: 0, nodeId: 'b' };
    expect(() => hlc.receive(remote)).toThrow();
  });

  it('should compare timestamps correctly', () => {
    const a: HLCTimestamp = { wallClock: 100, logical: 0, nodeId: 'a' };
    const b: HLCTimestamp = { wallClock: 200, logical: 0, nodeId: 'b' };
    expect(HybridLogicalClock.compare(a, b)).toBeLessThan(0);
    expect(HybridLogicalClock.compare(b, a)).toBeGreaterThan(0);
  });

  it('should break ties by logical counter', () => {
    const a: HLCTimestamp = { wallClock: 100, logical: 1, nodeId: 'a' };
    const b: HLCTimestamp = { wallClock: 100, logical: 2, nodeId: 'b' };
    expect(HybridLogicalClock.compare(a, b)).toBeLessThan(0);
  });

  it('should break ties by node id', () => {
    const a: HLCTimestamp = { wallClock: 100, logical: 1, nodeId: 'a' };
    const b: HLCTimestamp = { wallClock: 100, logical: 1, nodeId: 'b' };
    expect(HybridLogicalClock.compare(a, b)).toBeLessThan(0);
    expect(HybridLogicalClock.compare(b, a)).toBeGreaterThan(0);
  });

  it('should detect equal timestamps', () => {
    const ts: HLCTimestamp = { wallClock: 100, logical: 1, nodeId: 'a' };
    expect(HybridLogicalClock.equal(ts, { ...ts })).toBe(true);
  });

  it('should return max timestamp', () => {
    const a: HLCTimestamp = { wallClock: 100, logical: 0, nodeId: 'a' };
    const b: HLCTimestamp = { wallClock: 200, logical: 0, nodeId: 'b' };
    expect(HybridLogicalClock.max(a, b)).toBe(b);
  });

  it('should return min timestamp', () => {
    const a: HLCTimestamp = { wallClock: 100, logical: 0, nodeId: 'a' };
    const b: HLCTimestamp = { wallClock: 200, logical: 0, nodeId: 'b' };
    expect(HybridLogicalClock.min(a, b)).toBe(a);
  });

  it('should track event count', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    hlc.now();
    hlc.now();
    hlc.now();
    expect(hlc.eventCount).toBe(3);
  });

  it('should track last sent timestamp', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    expect(hlc.lastSent()).toBeNull();
    const ts = hlc.now();
    expect(hlc.lastSent()).toEqual(ts);
  });

  it('should serialize and parse timestamp strings', () => {
    const ts: HLCTimestamp = { wallClock: 1234567890, logical: 42, nodeId: 'node-x' };
    const encoded = HybridLogicalClock.serializeTimestamp(ts);
    const decoded = HybridLogicalClock.parseTimestamp(encoded);
    expect(decoded.wallClock).toBe(1234567890);
    expect(decoded.logical).toBe(42);
    expect(decoded.nodeId).toBe('node-x');
  });

  it('should fork clock with same state', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    hlc.now();
    hlc.now();
    const forked = hlc.fork('b');
    expect(forked.nodeId).toBe('b');
    const ts = forked.now();
    expect(ts.nodeId).toBe('b');
  });

  it('should track drift history', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    wallTime = 1000;
    hlc.receive({ wallClock: 1050, logical: 0, nodeId: 'b' });
    hlc.receive({ wallClock: 1100, logical: 0, nodeId: 'c' });
    expect(hlc.maxObservedDrift()).toBeGreaterThan(0);
    expect(hlc.averageDrift()).toBeGreaterThan(0);
  });

  it('should handle rapid succession of events', () => {
    const hlc = new HybridLogicalClock('a', { physicalClock: fakeClock });
    const timestamps: HLCTimestamp[] = [];
    for (let i = 0; i < 100; i++) {
      timestamps.push(hlc.now());
    }
    for (let i = 1; i < timestamps.length; i++) {
      expect(HybridLogicalClock.happensBefore(timestamps[i - 1], timestamps[i])).toBe(true);
    }
  });
});