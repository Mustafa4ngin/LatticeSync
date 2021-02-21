import { CompactionManager } from '../../src/storage/compaction';
import { VectorClock } from '../../src/clocks/vector-clock';

describe('CompactionManager', () => {
  it('should start with no tombstones', () => {
    const cm = new CompactionManager('a');
    expect(cm.tombstoneCount()).toBe(0);
  });

  it('should register tombstones', () => {
    const cm = new CompactionManager('a');
    cm.registerTombstone('key1', 'id1');
    cm.registerTombstone('key2', 'id2');
    expect(cm.tombstoneCount()).toBe(2);
  });

  it('should calculate tombstone ratio', () => {
    const cm = new CompactionManager('a');
    cm.updateEntryCount(100);
    cm.registerTombstone('k1', 'id1');
    cm.registerTombstone('k2', 'id2');
    expect(cm.tombstoneRatio()).toBeCloseTo(0.02);
  });

  it('should return 0 ratio when no entries', () => {
    const cm = new CompactionManager('a');
    expect(cm.tombstoneRatio()).toBe(0);
  });

  it('should not need compaction below threshold', () => {
    const cm = new CompactionManager('a', { minEntriesBeforeCompact: 100 });
    cm.updateEntryCount(50);
    expect(cm.needsCompaction()).toBe(false);
  });

  it('should need compaction with high tombstone ratio', () => {
    const cm = new CompactionManager('a', {
      minEntriesBeforeCompact: 10,
      maxTombstoneRatio: 0.1,
      maxTombstoneAge: 999999999,
    });
    cm.updateEntryCount(100);
    for (let i = 0; i < 15; i++) {
      cm.registerTombstone(`k${i}`, `id${i}`);
    }
    expect(cm.needsCompaction()).toBe(true);
  });

  it('should compact expired tombstones', (done) => {
    const cm = new CompactionManager('a', { maxTombstoneAge: 1 });
    cm.registerTombstone('k1', 'id1');
    cm.registerTombstone('k2', 'id2');
    setTimeout(() => {
      const stats = cm.compact();
      expect(stats.tombstonesRemoved).toBe(2);
      expect(cm.tombstoneCount()).toBe(0);
      done();
    }, 5);
  });

  it('should not compact non-expired tombstones', () => {
    const cm = new CompactionManager('a', { maxTombstoneAge: 999999999 });
    cm.registerTombstone('k1', 'id1');
    const stats = cm.compact();
    expect(stats.tombstonesRemoved).toBe(0);
    expect(cm.tombstoneCount()).toBe(1);
  });

  it('should track compaction stats', (done) => {
    const cm = new CompactionManager('a', { maxTombstoneAge: 1 });
    cm.registerTombstone('k1', 'id1');
    setTimeout(() => {
      cm.compact();
      const stats = cm.stats();
      expect(stats.compactionRuns).toBe(1);
      expect(stats.tombstonesRemoved).toBe(1);
      done();
    }, 5);
  });

  it('should update peer stability', () => {
    const cm = new CompactionManager('a');
    const vc = new VectorClock('b', new Map([['a', 5], ['b', 3]]));
    cm.updatePeerStability('b', vc);
    expect(cm.globalStableCut().get('a')).toBe(5);
  });

  it('should compute global stable cut as minimum', () => {
    const cm = new CompactionManager('a');
    cm.updatePeerStability('b', new VectorClock('b', new Map([['a', 5], ['b', 3]])));
    cm.updatePeerStability('c', new VectorClock('c', new Map([['a', 3], ['b', 7]])));
    const cut = cm.globalStableCut();
    expect(cut.get('a')).toBe(3);
    expect(cut.get('b')).toBe(3);
  });

  it('should check stability of a version', () => {
    const cm = new CompactionManager('a');
    cm.updatePeerStability('b', new VectorClock('b', new Map([['a', 5]])));
    expect(cm.isStable('a', 3)).toBe(true);
    expect(cm.isStable('a', 7)).toBe(false);
  });

  it('should return stability window', () => {
    const cm = new CompactionManager('a');
    cm.registerTombstone('k1', 'id1');
    const window = cm.stableWindow();
    expect(window.nodeId).toBe('a');
    expect(window.unstableEntries).toBe(1);
  });

  it('should return and update policy', () => {
    const cm = new CompactionManager('a');
    expect(cm.policy().maxTombstoneAge).toBe(3600000);
    cm.updatePolicy({ maxTombstoneAge: 1000 });
    expect(cm.policy().maxTombstoneAge).toBe(1000);
  });

  it('should reset all state', () => {
    const cm = new CompactionManager('a');
    cm.registerTombstone('k1', 'id1');
    cm.reset();
    expect(cm.tombstoneCount()).toBe(0);
    expect(cm.stats().compactionRuns).toBe(0);
  });
});