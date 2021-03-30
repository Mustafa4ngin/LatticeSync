import { MetricsCollector } from '../../src/storage/metrics';

describe('MetricsCollector', () => {
  it('should start empty', () => {
    const mc = new MetricsCollector();
    const m = mc.get();
    expect(m.totalSnapshots).toBe(0);
    expect(m.totalWalEntries).toBe(0);
  });

  it('should record snapshots', () => {
    const mc = new MetricsCollector();
    mc.recordSnapshot(1024);
    mc.recordSnapshot(2048);
    expect(mc.get().totalSnapshots).toBe(2);
    expect(mc.get().bytesInSnapshots).toBe(3072);
  });

  it('should record WAL entries', () => {
    const mc = new MetricsCollector();
    mc.recordWalEntry(100);
    expect(mc.get().totalWalEntries).toBe(1);
    expect(mc.get().bytesInWal).toBe(100);
  });

  it('should record compactions', () => {
    const mc = new MetricsCollector();
    mc.recordTombstone();
    mc.recordTombstone();
    mc.recordCompaction(1);
    expect(mc.get().totalCompactions).toBe(1);
    expect(mc.get().tombstoneCount).toBe(1);
  });

  it('should reset', () => {
    const mc = new MetricsCollector();
    mc.recordSnapshot(100);
    mc.reset();
    expect(mc.get().totalSnapshots).toBe(0);
  });
});