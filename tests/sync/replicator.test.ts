import { Replicator } from '../../src/sync/replicator';
import { GCounter } from '../../src/counters/g-counter';
import { ORSet } from '../../src/sets/or-set';

describe('Replicator', () => {
  it('should register and track replicas', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    r.register('counter-1', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));
    expect(r.size).toBe(1);
    expect(r.has('counter-1')).toBe(true);
    expect(r.ids()).toContain('counter-1');
  });

  it('should get state of registered replicas', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    gc.increment(5);
    r.register('c1', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));
    const state = r.getState('c1');
    expect(state).toBeDefined();
    expect((state as any).entries['node-1']).toBe(5);
  });

  it('should apply remote state', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    r.register('c1', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));

    const remote = new GCounter('node-2');
    remote.increment(10);
    r.applyRemote('c1', remote.state(), 'node-2');
    expect(gc.value()).toBe(10);
    expect(r.stats().totalSyncs).toBe(1);
  });

  it('should sync two replicators bidirectionally', () => {
    const r1 = new Replicator('node-1');
    const r2 = new Replicator('node-2');

    const gc1 = new GCounter('node-1');
    const gc2 = new GCounter('node-2');
    gc1.increment(10);
    gc2.increment(20);

    r1.register('counter', 'g-counter', () => gc1.state(), (s) => gc1.merge(s as any));
    r2.register('counter', 'g-counter', () => gc2.state(), (s) => gc2.merge(s as any));

    r1.syncWith(r2);
    expect(gc1.value()).toBe(30);
    expect(gc2.value()).toBe(30);
  });

  it('should apply batch of remote states', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    const os = new ORSet<string>('node-1');
    r.register('counter', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));
    r.register('set', 'or-set', () => os.state(), (s) => os.merge(s as any));

    const remoteGc = new GCounter('node-2');
    remoteGc.increment(5);
    const remoteOs = new ORSet<string>('node-2');
    remoteOs.add('hello');

    const applied = r.applyRemoteBatch({
      counter: remoteGc.state(),
      set: remoteOs.state(),
    }, 'node-2');
    expect(applied).toBe(2);
    expect(gc.value()).toBe(5);
    expect(os.has('hello')).toBe(true);
  });

  it('should emit sync events', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    r.register('c1', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));

    const events: any[] = [];
    r.on('sync', (e) => events.push(e));
    r.applyRemote('c1', new GCounter('node-2').state(), 'node-2');
    expect(events).toHaveLength(1);
    expect(events[0].key).toBe('c1');
  });

  it('should track recent syncs', () => {
    const r = new Replicator('node-1');
    const gc = new GCounter('node-1');
    r.register('c1', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));
    r.applyRemote('c1', new GCounter('n2').state(), 'n2');
    r.applyRemote('c1', new GCounter('n3').state(), 'n3');
    const recent = r.recentSyncs(5);
    expect(recent).toHaveLength(2);
    expect(recent[0].peerId).toBe('n2');
  });

  it('should prevent duplicate registration', () => {
    const r = new Replicator('node-1');
    r.register('c1', 'g-counter', () => ({ type: 'test' }), () => {});
    expect(() => r.register('c1', 'g-counter', () => ({ type: 'test' }), () => {})).toThrow('already registered');
  });

  it('should unregister replicas', () => {
    const r = new Replicator('node-1');
    r.register('c1', 'g-counter', () => ({ type: 'test' }), () => {});
    expect(r.unregister('c1')).toBe(true);
    expect(r.has('c1')).toBe(false);
  });

  it('should reset all state', () => {
    const r = new Replicator('node-1');
    r.register('c1', 'g-counter', () => ({ type: 'test' }), () => {});
    r.reset();
    expect(r.size).toBe(0);
    expect(r.stats().totalSyncs).toBe(0);
  });
});