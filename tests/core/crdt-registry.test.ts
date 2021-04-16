import { CRDTRegistry } from '../../src/core/crdt-registry';
import { GCounter } from '../../src/counters/g-counter';
import { ORSet } from '../../src/sets/or-set';

describe('CRDTRegistry', () => {
  it('should register and create CRDTs', () => {
    const reg = new CRDTRegistry();
    reg.register({ type: 'g-counter', constructor: GCounter, description: 'Grow-only counter', category: 'counter' });
    const gc = reg.create<GCounter>('g-counter', 'node-1');
    expect(gc.nodeId).toBe('node-1');
    gc.increment();
    expect(gc.value()).toBe(1);
  });

  it('should prevent duplicate registration', () => {
    const reg = new CRDTRegistry();
    reg.register({ type: 'g-counter', constructor: GCounter, description: '', category: 'counter' });
    expect(() => reg.register({ type: 'g-counter', constructor: GCounter, description: '', category: 'counter' })).toThrow('already registered');
  });

  it('should throw on unknown type creation', () => {
    const reg = new CRDTRegistry();
    expect(() => reg.create('nonexistent', 'a')).toThrow('Unknown CRDT type');
  });

  it('should list types and filter by category', () => {
    const reg = new CRDTRegistry();
    reg.register({ type: 'g-counter', constructor: GCounter, description: '', category: 'counter' });
    reg.register({ type: 'or-set', constructor: ORSet, description: '', category: 'set' });
    expect(reg.types()).toEqual(['g-counter', 'or-set']);
    expect(reg.byCategory('counter')).toHaveLength(1);
    expect(reg.byCategory('set')).toHaveLength(1);
  });

  it('should unregister types', () => {
    const reg = new CRDTRegistry();
    reg.register({ type: 'g-counter', constructor: GCounter, description: '', category: 'counter' });
    expect(reg.unregister('g-counter')).toBe(true);
    expect(reg.has('g-counter')).toBe(false);
  });

  it('should report size and entries', () => {
    const reg = new CRDTRegistry();
    reg.register({ type: 'g-counter', constructor: GCounter, description: 'GC', category: 'counter' });
    expect(reg.size).toBe(1);
    expect(reg.entries()[0].description).toBe('GC');
  });
});