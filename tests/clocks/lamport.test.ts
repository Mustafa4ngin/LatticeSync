import { LamportClock } from '../../src/clocks/lamport';

describe('LamportClock', () => {
  it('should initialize with counter 0', () => {
    const clock = new LamportClock('node-a');
    expect(clock.counter).toBe(0);
    expect(clock.nodeId).toBe('node-a');
  });

  it('should increment on tick', () => {
    const clock = new LamportClock('node-a');
    const ts1 = clock.tick();
    expect(ts1).toBe(1);
    const ts2 = clock.tick();
    expect(ts2).toBe(2);
  });

  it('should increment on send', () => {
    const clock = new LamportClock('node-a');
    const ts = clock.send();
    expect(ts).toBe(1);
  });

  it('should take max on receive', () => {
    const clock = new LamportClock('node-a');
    clock.tick();
    const ts = clock.receive(10);
    expect(ts).toBe(11);
  });

  it('should handle receive with lower remote timestamp', () => {
    const clock = new LamportClock('node-a', 20);
    const ts = clock.receive(5);
    expect(ts).toBe(21);
  });

  it('should track happens-before relationship', () => {
    const clock = new LamportClock('node-a');
    expect(clock.happensBefore(1, 2)).toBe(true);
    expect(clock.happensBefore(2, 1)).toBe(false);
  });

  it('should detect concurrent timestamps', () => {
    const clock = new LamportClock('node-a');
    expect(clock.concurrent(5, 5)).toBe(true);
    expect(clock.concurrent(5, 6)).toBe(false);
  });

  it('should merge states correctly', () => {
    const a = new LamportClock('a', 5);
    const b = new LamportClock('b', 10);
    a.merge(b.state());
    expect(a.counter).toBe(10);
  });

  it('should fork with same counter', () => {
    const a = new LamportClock('a');
    a.tick();
    a.tick();
    const b = a.fork('b');
    expect(b.nodeId).toBe('b');
    expect(b.counter).toBe(2);
  });

  it('should calculate distance between clocks', () => {
    const a = new LamportClock('a', 5);
    const b = new LamportClock('b', 12);
    expect(a.distanceTo(b)).toBe(7);
  });

  it('should witness higher remote timestamp', () => {
    const clock = new LamportClock('a', 3);
    clock.witness(10);
    expect(clock.counter).toBe(10);
  });

  it('should not witness lower remote timestamp', () => {
    const clock = new LamportClock('a', 10);
    clock.witness(3);
    expect(clock.counter).toBe(10);
  });

  it('should serialize and deserialize', () => {
    const original = new LamportClock('node-x', 42);
    const serialized = original.serialize();
    const restored = LamportClock.deserialize(serialized);
    expect(restored.nodeId).toBe('node-x');
    expect(restored.counter).toBe(42);
  });

  it('should maintain history', () => {
    const clock = new LamportClock('a');
    clock.tick('event-1');
    clock.tick('event-2');
    clock.send('send-1');
    expect(clock.history.length).toBe(3);
    expect(clock.history[0].event).toBe('event-1');
    expect(clock.history[0].counter).toBe(1);
  });

  it('should limit history size', () => {
    const clock = new LamportClock('a', 0, 3);
    for (let i = 0; i < 10; i++) clock.tick();
    expect(clock.history.length).toBe(3);
    expect(clock.history[0].counter).toBe(8);
  });

  it('should reset to zero', () => {
    const clock = new LamportClock('a');
    clock.tick();
    clock.tick();
    clock.reset();
    expect(clock.counter).toBe(0);
    expect(clock.history.length).toBe(0);
  });

  it('should simulate message exchange between two nodes', () => {
    const a = new LamportClock('a');
    const b = new LamportClock('b');
    const t1 = a.send();
    const t2 = b.receive(t1);
    expect(t2).toBeGreaterThan(t1);
    const t3 = b.send();
    const t4 = a.receive(t3);
    expect(t4).toBeGreaterThan(t3);
  });
});