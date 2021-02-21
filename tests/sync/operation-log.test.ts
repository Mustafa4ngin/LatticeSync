import { OperationLog } from '../../src/sync/operation-log';

describe('OperationLog', () => {
  it('should start empty', () => {
    const log = new OperationLog('a');
    expect(log.length).toBe(0);
  });

  it('should append operations', () => {
    const log = new OperationLog('a');
    const entry = log.append('add', 'key1', 'val1');
    expect(entry.sequence).toBe(1);
    expect(entry.operation.type).toBe('add');
    expect(log.length).toBe(1);
  });

  it('should append with causal dependencies', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    const entry = log.append('set', 'k2');
    expect(entry.causalDeps).toContain(1);
  });

  it('should get entries since a sequence', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    log.append('add', 'k2');
    log.append('add', 'k3');
    const entries = log.entriesSince(1);
    expect(entries.length).toBe(2);
  });

  it('should filter entries by node', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    const entries = log.entriesByNode('a');
    expect(entries.length).toBe(1);
    expect(log.entriesByNode('b').length).toBe(0);
  });

  it('should filter entries by type', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    log.append('remove', 'k1');
    log.append('add', 'k2');
    expect(log.entriesByType('add').length).toBe(2);
    expect(log.entriesByType('remove').length).toBe(1);
  });

  it('should filter entries by key', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    log.append('add', 'k2');
    log.append('set', 'k1');
    expect(log.entriesForKey('k1').length).toBe(2);
  });

  it('should receive remote entries', () => {
    const a = new OperationLog('a');
    a.append('add', 'k1');
    a.append('add', 'k2');

    const b = new OperationLog('b');
    const applied = b.receive(a.state().entries);
    expect(applied).toBe(2);
    expect(b.length).toBe(2);
  });

  it('should not apply duplicate entries', () => {
    const a = new OperationLog('a');
    a.append('add', 'k1');
    const entries = a.state().entries;

    const b = new OperationLog('b');
    b.receive(entries);
    const applied = b.receive(entries);
    expect(applied).toBe(0);
  });

  it('should compact old entries', () => {
    const log = new OperationLog('a');
    for (let i = 0; i < 10; i++) log.append('add', `k${i}`);
    const removed = log.compact(5);
    expect(removed).toBe(5);
    expect(log.length).toBe(5);
  });

  it('should return vector clock', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    log.append('add', 'k2');
    const vc = log.vectorClock();
    expect(vc.get('a')).toBe(2);
  });

  it('should clear all entries', () => {
    const log = new OperationLog('a');
    log.append('add', 'k1');
    log.clear();
    expect(log.length).toBe(0);
  });

  it('should report pending count', () => {
    const log = new OperationLog('a');
    expect(log.pendingCount()).toBe(0);
  });

  it('should respect max size', () => {
    const log = new OperationLog('a', 5);
    for (let i = 0; i < 10; i++) log.append('add', `k${i}`);
    expect(log.length).toBe(5);
  });

  it('should handle state round-trip', () => {
    const a = new OperationLog('a');
    a.append('add', 'k1', 'v1');
    a.append('set', 'k1', 'v2');
    const state = a.state();
    expect(state.nodeId).toBe('a');
    expect(state.entries.length).toBe(2);
  });
});