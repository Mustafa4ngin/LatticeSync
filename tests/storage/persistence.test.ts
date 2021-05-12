import { MemoryPersistenceAdapter, StatePersistence } from '../../src/storage/persistence';

describe('MemoryPersistenceAdapter', () => {
  it('should save and load data', () => {
    const adapter = new MemoryPersistenceAdapter();
    adapter.save('key1', 'data1');
    expect(adapter.load('key1')).toBe('data1');
  });

  it('should return null for missing keys', () => {
    const adapter = new MemoryPersistenceAdapter();
    expect(adapter.load('missing')).toBeNull();
  });

  it('should delete keys', () => {
    const adapter = new MemoryPersistenceAdapter();
    adapter.save('key1', 'data1');
    expect(adapter.delete('key1')).toBe(true);
    expect(adapter.load('key1')).toBeNull();
  });

  it('should list keys', () => {
    const adapter = new MemoryPersistenceAdapter();
    adapter.save('a', '1');
    adapter.save('b', '2');
    expect(adapter.keys().sort()).toEqual(['a', 'b']);
  });

  it('should clear all data', () => {
    const adapter = new MemoryPersistenceAdapter();
    adapter.save('a', '1');
    adapter.save('b', '2');
    adapter.clear();
    expect(adapter.size).toBe(0);
  });

  it('should report total bytes', () => {
    const adapter = new MemoryPersistenceAdapter();
    adapter.save('k', 'val');
    expect(adapter.totalBytes()).toBeGreaterThan(0);
  });
});

describe('StatePersistence', () => {
  it('should save and load CRDT state with integrity check', () => {
    const adapter = new MemoryPersistenceAdapter();
    const persistence = new StatePersistence(adapter);
    const state = { type: 'g-counter', entries: { node1: 5 } };
    persistence.save('counter-1', 'g-counter', 'node1', state);
    const envelope = persistence.load('counter-1');
    expect(envelope).not.toBeNull();
    expect(envelope!.type).toBe('g-counter');
    expect(envelope!.payload).toEqual(state);
  });

  it('should detect corrupted data', () => {
    const adapter = new MemoryPersistenceAdapter();
    const persistence = new StatePersistence(adapter);
    persistence.save('c1', 'g-counter', 'n1', { type: 'g-counter', entries: {} });
    const raw = adapter.load('c1')!;
    const tampered = raw.replace('"entries":{}', '"entries":{"hack":999}');
    adapter.save('c1', tampered);
    expect(() => persistence.load('c1')).toThrow('Integrity check failed');
  });

  it('should check existence with has()', () => {
    const adapter = new MemoryPersistenceAdapter();
    const persistence = new StatePersistence(adapter);
    persistence.save('c1', 'g-counter', 'n1', { type: 'test' });
    expect(persistence.has('c1')).toBe(true);
    expect(persistence.has('missing')).toBe(false);
  });

  it('should delete persisted state', () => {
    const adapter = new MemoryPersistenceAdapter();
    const persistence = new StatePersistence(adapter);
    persistence.save('c1', 'g-counter', 'n1', { type: 'test' });
    expect(persistence.delete('c1')).toBe(true);
    expect(persistence.has('c1')).toBe(false);
  });

  it('should list and clear keys', () => {
    const adapter = new MemoryPersistenceAdapter();
    const persistence = new StatePersistence(adapter);
    persistence.save('a', 'g-counter', 'n1', { type: 'test' });
    persistence.save('b', 'or-set', 'n1', { type: 'test2' });
    expect(persistence.keys().sort()).toEqual(['a', 'b']);
    persistence.clear();
    expect(persistence.keys()).toHaveLength(0);
  });
});