import { Replicator } from '../../src/sync/replicator';
import { GCounter } from '../../src/counters/g-counter';
import { ORSet } from '../../src/sets/or-set';
import { LWWMap } from '../../src/maps/lww-map';

describe('Replicator Convergence Integration', () => {
  it('should converge 3 nodes with GCounters after full sync', () => {
    const nodes = ['a', 'b', 'c'];
    const replicators = nodes.map(id => new Replicator(id));
    const counters = nodes.map(id => {
      const gc = new GCounter(id);
      return gc;
    });

    counters.forEach((gc, i) => {
      gc.increment((i + 1) * 10);
      replicators[i].register('counter', 'g-counter', () => gc.state(), (s) => gc.merge(s as any));
    });

    for (let i = 0; i < replicators.length; i++) {
      for (let j = i + 1; j < replicators.length; j++) {
        replicators[i].syncWith(replicators[j]);
      }
    }

    const values = counters.map(gc => gc.value());
    expect(new Set(values).size).toBe(1);
    expect(values[0]).toBe(60);
  });

  it('should converge 5 nodes with ORSets after pairwise sync', () => {
    const N = 5;
    const replicators: Replicator[] = [];
    const sets: ORSet<string>[] = [];

    for (let i = 0; i < N; i++) {
      const nodeId = `node-${i}`;
      const orSet = new ORSet<string>(nodeId);
      const rep = new Replicator(nodeId);

      for (let j = 0; j < 5; j++) {
        orSet.add(`${nodeId}-item-${j}`);
      }

      rep.register('shared-set', 'or-set', () => orSet.state(), (s) => orSet.merge(s as any));
      replicators.push(rep);
      sets.push(orSet);
    }

    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          replicators[i].syncWith(replicators[j]);
        }
      }
    }

    const sizes = sets.map(s => s.size);
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toBe(25);
  });

  it('should converge with concurrent add/remove on ORSet', () => {
    const r1 = new Replicator('node-1');
    const r2 = new Replicator('node-2');
    const s1 = new ORSet<string>('node-1');
    const s2 = new ORSet<string>('node-2');

    s1.add('shared-item');
    r1.register('s', 'or-set', () => s1.state(), (s) => s1.merge(s as any));
    r2.register('s', 'or-set', () => s2.state(), (s) => s2.merge(s as any));

    r1.syncWith(r2);
    expect(s2.has('shared-item')).toBe(true);

    s1.remove('shared-item');
    s2.add('shared-item');

    r1.syncWith(r2);
    expect(s1.has('shared-item')).toBe(true);
    expect(s2.has('shared-item')).toBe(true);
  });

  it('should handle multi-CRDT sync (counter + set + map)', () => {
    let clock1 = 0, clock2 = 0;
    const r1 = new Replicator('n1');
    const r2 = new Replicator('n2');

    const gc1 = new GCounter('n1');
    const gc2 = new GCounter('n2');
    gc1.increment(5);
    gc2.increment(10);

    const os1 = new ORSet<string>('n1');
    const os2 = new ORSet<string>('n2');
    os1.add('alpha');
    os2.add('beta');

    const m1 = new LWWMap<number>('n1', { physicalClock: () => ++clock1 });
    const m2 = new LWWMap<number>('n2', { physicalClock: () => ++clock2 });
    m1.set('x', 100);
    m2.set('y', 200);

    r1.register('counter', 'g-counter', () => gc1.state(), (s) => gc1.merge(s as any));
    r1.register('set', 'or-set', () => os1.state(), (s) => os1.merge(s as any));
    r1.register('map', 'lww-map', () => m1.state(), (s) => m1.merge(s as any));

    r2.register('counter', 'g-counter', () => gc2.state(), (s) => gc2.merge(s as any));
    r2.register('set', 'or-set', () => os2.state(), (s) => os2.merge(s as any));
    r2.register('map', 'lww-map', () => m2.state(), (s) => m2.merge(s as any));

    const synced = r1.syncWith(r2);
    expect(synced).toBe(6);

    expect(gc1.value()).toBe(15);
    expect(gc2.value()).toBe(15);
    expect(os1.has('alpha') && os1.has('beta')).toBe(true);
    expect(os2.has('alpha') && os2.has('beta')).toBe(true);
    expect(m1.get('y')).toBe(200);
    expect(m2.get('x')).toBe(100);
  });

  it('should track sync stats across multiple rounds', () => {
    const r1 = new Replicator('n1');
    const r2 = new Replicator('n2');
    const gc1 = new GCounter('n1');
    const gc2 = new GCounter('n2');

    r1.register('c', 'g-counter', () => gc1.state(), (s) => gc1.merge(s as any));
    r2.register('c', 'g-counter', () => gc2.state(), (s) => gc2.merge(s as any));

    r1.syncWith(r2);
    gc1.increment(5);
    r1.syncWith(r2);

    expect(r1.stats().totalSyncs).toBeGreaterThan(0);
    expect(r2.stats().totalSyncs).toBeGreaterThan(0);
  });
});