import { CRDTEventEmitter, CRDTEvent } from '../../src/core/observable';

describe('CRDTEventEmitter', () => {
  it('should emit and receive events', () => {
    const emitter = new CRDTEventEmitter();
    const received: CRDTEvent[] = [];
    emitter.on('change', (e) => received.push(e));
    emitter.emit({ type: 'change', source: 'test', timestamp: 1 });
    expect(received).toHaveLength(1);
    expect(received[0].source).toBe('test');
  });

  it('should support multiple listeners', () => {
    const emitter = new CRDTEventEmitter();
    let count = 0;
    emitter.on('change', () => count++);
    emitter.on('change', () => count++);
    emitter.emit({ type: 'change', source: 'test', timestamp: 1 });
    expect(count).toBe(2);
  });

  it('should unsubscribe via returned function', () => {
    const emitter = new CRDTEventEmitter();
    let count = 0;
    const unsub = emitter.on('change', () => count++);
    emitter.emit({ type: 'change', source: 'test', timestamp: 1 });
    unsub();
    emitter.emit({ type: 'change', source: 'test', timestamp: 2 });
    expect(count).toBe(1);
  });

  it('should support once()', () => {
    const emitter = new CRDTEventEmitter();
    let count = 0;
    emitter.once('merge', () => count++);
    emitter.emit({ type: 'merge', source: 'test', timestamp: 1 });
    emitter.emit({ type: 'merge', source: 'test', timestamp: 2 });
    expect(count).toBe(1);
  });

  it('should support onAny()', () => {
    const emitter = new CRDTEventEmitter();
    const types: string[] = [];
    emitter.onAny((e) => types.push(e.type));
    emitter.emit({ type: 'change', source: 'a', timestamp: 1 });
    emitter.emit({ type: 'merge', source: 'b', timestamp: 2 });
    emitter.emit({ type: 'delete', source: 'c', timestamp: 3 });
    expect(types).toEqual(['change', 'merge', 'delete']);
  });

  it('should pause and resume', () => {
    const emitter = new CRDTEventEmitter();
    const received: CRDTEvent[] = [];
    emitter.on('change', (e) => received.push(e));
    emitter.pause();
    emitter.emit({ type: 'change', source: 'paused', timestamp: 1 });
    expect(received).toHaveLength(0);
    expect(emitter.queueSize).toBe(1);
    emitter.resume();
    expect(received).toHaveLength(1);
    expect(received[0].source).toBe('paused');
  });

  it('should track event count', () => {
    const emitter = new CRDTEventEmitter();
    emitter.emit({ type: 'change', source: 'a', timestamp: 1 });
    emitter.emit({ type: 'merge', source: 'b', timestamp: 2 });
    expect(emitter.eventCount).toBe(2);
  });

  it('should remove all listeners', () => {
    const emitter = new CRDTEventEmitter();
    emitter.on('change', () => {});
    emitter.on('merge', () => {});
    emitter.onAny(() => {});
    expect(emitter.listenerCount()).toBeGreaterThan(0);
    emitter.removeAllListeners();
    expect(emitter.listenerCount()).toBe(0);
  });

  it('should remove listeners by type', () => {
    const emitter = new CRDTEventEmitter();
    emitter.on('change', () => {});
    emitter.on('merge', () => {});
    emitter.removeAllListeners('change');
    expect(emitter.listenerCount('change')).toBe(0);
    expect(emitter.listenerCount('merge')).toBe(1);
  });

  it('should off() a specific handler', () => {
    const emitter = new CRDTEventEmitter();
    let count = 0;
    const handler = () => count++;
    emitter.on('change', handler);
    emitter.off('change', handler);
    emitter.emit({ type: 'change', source: 'test', timestamp: 1 });
    expect(count).toBe(0);
  });

  it('should enforce max listeners', () => {
    const emitter = new CRDTEventEmitter(2);
    emitter.on('change', () => {});
    emitter.on('change', () => {});
    expect(() => emitter.on('change', () => {})).toThrow('Max listeners');
  });

  it('should carry key and value in events', () => {
    const emitter = new CRDTEventEmitter<number>();
    let captured: CRDTEvent<number> | null = null;
    emitter.on('change', (e) => { captured = e; });
    emitter.emit({ type: 'change', source: 'map', timestamp: 1, key: 'foo', value: 42 });
    expect(captured!.key).toBe('foo');
    expect(captured!.value).toBe(42);
  });
});