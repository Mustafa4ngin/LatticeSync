import { WriteAheadLog } from '../../src/storage/wal';

describe('WriteAheadLog', () => {
  it('should start empty', () => {
    const wal = new WriteAheadLog('a');
    expect(wal.length).toBe(0);
    expect(wal.currentLsn).toBe(0);
  });

  it('should append entries', () => {
    const wal = new WriteAheadLog('a');
    const entry = wal.append('add', 'g-counter', { key: 'k1', after: 5 });
    expect(entry.lsn).toBe(1);
    expect(entry.operation).toBe('add');
    expect(wal.length).toBe(1);
  });

  it('should increment LSN on each append', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 'c1');
    wal.append('set', 'c2');
    expect(wal.currentLsn).toBe(2);
  });

  it('should flush pending entries', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    wal.append('add', 't');
    expect(wal.isDirty).toBe(true);
    const flushed = wal.flush();
    expect(flushed).toBe(2);
    expect(wal.isDirty).toBe(false);
    expect(wal.flushedLsn).toBe(2);
  });

  it('should detect when flush is needed', () => {
    const wal = new WriteAheadLog('a', { flushThreshold: 3 });
    wal.append('add', 't');
    wal.append('add', 't');
    expect(wal.needsFlush()).toBe(false);
    wal.append('add', 't');
    expect(wal.needsFlush()).toBe(true);
  });

  it('should checkpoint', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    wal.flush();
    const cp = wal.checkpoint();
    expect(cp).toBe(wal.flushedLsn);
  });

  it('should get entries since LSN', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    wal.append('set', 't');
    wal.append('remove', 't');
    const entries = wal.entriesSince(1);
    expect(entries.length).toBe(2);
  });

  it('should filter by key', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't', { key: 'k1' });
    wal.append('add', 't', { key: 'k2' });
    wal.append('set', 't', { key: 'k1' });
    expect(wal.entriesForKey('k1').length).toBe(2);
  });

  it('should filter by CRDT type', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 'g-counter');
    wal.append('add', 'or-set');
    expect(wal.entriesForType('g-counter').length).toBe(1);
  });

  it('should get entry by LSN', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    const entry = wal.getEntry(1);
    expect(entry?.lsn).toBe(1);
  });

  it('should replay entries with handler', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't', { after: 'v1' });
    wal.append('set', 't', { after: 'v2' });
    const replayed: string[] = [];
    const count = wal.replay(0, (e) => replayed.push(e.operation));
    expect(count).toBe(2);
    expect(replayed).toEqual(['add', 'set']);
  });

  it('should truncate entries up to LSN', () => {
    const wal = new WriteAheadLog('a');
    for (let i = 0; i < 5; i++) wal.append('add', 't');
    const removed = wal.truncate(3);
    expect(removed).toBe(3);
    expect(wal.length).toBe(2);
  });

  it('should compact entries', () => {
    const wal = new WriteAheadLog('a', { compactRatio: 0.5 });
    for (let i = 0; i < 10; i++) wal.append('add', 't');
    const compacted = wal.compact();
    expect(compacted).toBe(5);
    expect(wal.length).toBe(5);
  });

  it('should track total bytes written', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 'counter', { after: 42 });
    expect(wal.totalBytesWritten()).toBeGreaterThan(0);
  });

  it('should return last entry', () => {
    const wal = new WriteAheadLog('a');
    expect(wal.lastEntry()).toBeUndefined();
    wal.append('add', 't');
    expect(wal.lastEntry()?.lsn).toBe(1);
  });

  it('should clear all state', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    wal.clear();
    expect(wal.length).toBe(0);
    expect(wal.currentLsn).toBe(0);
  });

  it('should serialize to JSON', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    const json = wal.serialize();
    const parsed = JSON.parse(json);
    expect(parsed.nodeId).toBe('a');
    expect(parsed.entries.length).toBe(1);
  });

  it('should enforce max entries', () => {
    const wal = new WriteAheadLog('a', { maxEntries: 5 });
    for (let i = 0; i < 10; i++) wal.append('add', 't');
    expect(wal.length).toBeLessThanOrEqual(5);
  });

  it('should count pending flush entries', () => {
    const wal = new WriteAheadLog('a');
    wal.append('add', 't');
    wal.append('add', 't');
    expect(wal.pendingFlushCount()).toBe(2);
    wal.flush();
    expect(wal.pendingFlushCount()).toBe(0);
  });
});