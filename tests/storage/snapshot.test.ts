import { SnapshotManager } from '../../src/storage/snapshot';

describe('SnapshotManager', () => {
  it('should start empty', () => {
    const sm = new SnapshotManager('a');
    expect(sm.count).toBe(0);
  });

  it('should create a snapshot', () => {
    const sm = new SnapshotManager('a');
    const meta = sm.create('g-counter', { type: 'g-counter', entries: { a: 5 } });
    expect(meta.nodeId).toBe('a');
    expect(meta.crdtType).toBe('g-counter');
    expect(meta.sizeBytes).toBeGreaterThan(0);
    expect(sm.count).toBe(1);
  });

  it('should get snapshot by id', () => {
    const sm = new SnapshotManager('a');
    const meta = sm.create('g-counter', { type: 'g-counter', entries: {} });
    const snap = sm.get(meta.id);
    expect(snap).toBeDefined();
    expect(snap!.metadata.id).toBe(meta.id);
  });

  it('should get latest snapshot', () => {
    const sm = new SnapshotManager('a');
    sm.create('type-a', { type: 'type-a' });
    sm.create('type-b', { type: 'type-b' });
    const latest = sm.getLatest();
    expect(latest?.metadata.crdtType).toBe('type-b');
  });

  it('should get latest by type', () => {
    const sm = new SnapshotManager('a');
    sm.create('type-a', { type: 'a-1' });
    sm.create('type-b', { type: 'b-1' });
    sm.create('type-a', { type: 'a-2' });
    const latest = sm.getLatest('type-a');
    expect(latest?.data.type).toBe('a-2');
  });

  it('should list snapshots', () => {
    const sm = new SnapshotManager('a');
    sm.create('t1', { type: 't1' });
    sm.create('t2', { type: 't2' });
    expect(sm.list().length).toBe(2);
  });

  it('should list snapshots filtered by type', () => {
    const sm = new SnapshotManager('a');
    sm.create('t1', { type: 't1' });
    sm.create('t2', { type: 't2' });
    expect(sm.list('t1').length).toBe(1);
  });

  it('should delete snapshot', () => {
    const sm = new SnapshotManager('a');
    const meta = sm.create('t1', { type: 't1' });
    expect(sm.delete(meta.id)).toBe(true);
    expect(sm.count).toBe(0);
  });

  it('should verify checksum', () => {
    const sm = new SnapshotManager('a');
    const meta = sm.create('t1', { type: 't1', data: 'test' });
    expect(sm.verify(meta.id)).toBe(true);
  });

  it('should restore snapshot data', () => {
    const sm = new SnapshotManager('a');
    const state = { type: 'g-counter', entries: { a: 10 } };
    const meta = sm.create('g-counter', state);
    const restored = sm.restore(meta.id);
    expect(restored).toEqual(state);
  });

  it('should throw on restoring non-existent snapshot', () => {
    const sm = new SnapshotManager('a');
    expect(() => sm.restore('nonexistent')).toThrow();
  });

  it('should serialize and deserialize', () => {
    const sm = new SnapshotManager('a');
    const meta = sm.create('t1', { type: 't1' });
    const serialized = sm.serialize(meta.id);
    const sm2 = new SnapshotManager('b');
    const restored = sm2.deserializeAndStore(serialized);
    expect(restored.id).toBe(meta.id);
    expect(sm2.count).toBe(1);
  });

  it('should track total size', () => {
    const sm = new SnapshotManager('a');
    sm.create('t1', { type: 't1', data: 'abc' });
    expect(sm.totalSize()).toBeGreaterThan(0);
  });

  it('should prune old snapshots', () => {
    const sm = new SnapshotManager('a');
    for (let i = 0; i < 5; i++) sm.create('t', { type: `t${i}` });
    const pruned = sm.prune(2);
    expect(pruned).toBe(3);
    expect(sm.count).toBe(2);
  });

  it('should enforce max snapshots', () => {
    const sm = new SnapshotManager('a', 3);
    for (let i = 0; i < 5; i++) sm.create('t', { type: `t${i}` });
    expect(sm.count).toBe(3);
  });

  it('should clear all snapshots', () => {
    const sm = new SnapshotManager('a');
    sm.create('t', { type: 't' });
    sm.clear();
    expect(sm.count).toBe(0);
    expect(sm.totalSize()).toBe(0);
  });
});