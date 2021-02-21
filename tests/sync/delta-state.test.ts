import { DeltaStateManager } from '../../src/sync/delta-state';

describe('DeltaStateManager', () => {
  it('should start with sequence 0', () => {
    const dm = new DeltaStateManager('a');
    expect(dm.sequence).toBe(0);
  });

  it('should record deltas and increment sequence', () => {
    const dm = new DeltaStateManager('a');
    const seq = dm.recordDelta({ type: 'g-counter' });
    expect(seq).toBe(1);
    expect(dm.sequence).toBe(1);
  });

  it('should get deltas since a sequence', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'delta-1' });
    dm.recordDelta({ type: 'delta-2' });
    dm.recordDelta({ type: 'delta-3' });
    const deltas = dm.getDeltasSince(1);
    expect(deltas.length).toBe(2);
    expect(deltas[0].type).toBe('delta-2');
  });

  it('should prepare batch for peer', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    dm.recordDelta({ type: 'd2' });
    const batch = dm.prepareBatch('peer-b');
    expect(batch).not.toBeNull();
    expect(batch!.deltas.length).toBe(2);
    expect(batch!.sourceNode).toBe('a');
  });

  it('should return null batch when peer is fully synced', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    dm.acknowledge('peer-b', 1);
    const batch = dm.prepareBatch('peer-b');
    expect(batch).toBeNull();
  });

  it('should acknowledge peer progress', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    dm.recordDelta({ type: 'd2' });
    dm.acknowledge('peer-b', 1);
    expect(dm.peerAck('peer-b')).toBe(1);
    expect(dm.pendingCountFor('peer-b')).toBe(1);
  });

  it('should not regress ack', () => {
    const dm = new DeltaStateManager('a');
    dm.acknowledge('peer-b', 5);
    dm.acknowledge('peer-b', 3);
    expect(dm.peerAck('peer-b')).toBe(5);
  });

  it('should receive batch and apply deltas', () => {
    const dm = new DeltaStateManager('a');
    const applied: string[] = [];
    const batch = {
      sourceNode: 'b',
      sequenceStart: 1,
      sequenceEnd: 2,
      deltas: [{ type: 'remote-1' }, { type: 'remote-2' }],
      vectorClock: { b: 2 },
      timestamp: Date.now(),
    };
    const count = dm.receiveBatch(batch, (d) => applied.push(d.type));
    expect(count).toBe(2);
    expect(applied).toEqual(['remote-1', 'remote-2']);
  });

  it('should check if fully synced', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    expect(dm.isFullySynced('peer-b')).toBe(false);
    dm.acknowledge('peer-b', 1);
    expect(dm.isFullySynced('peer-b')).toBe(true);
  });

  it('should list peers', () => {
    const dm = new DeltaStateManager('a');
    dm.acknowledge('b', 1);
    dm.acknowledge('c', 2);
    expect(dm.peers().sort()).toEqual(['b', 'c']);
  });

  it('should return stats', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    dm.recordDelta({ type: 'd2' });
    const stats = dm.stats();
    expect(stats.totalDeltas).toBe(2);
  });

  it('should gc acknowledged deltas', () => {
    const dm = new DeltaStateManager('a');
    for (let i = 0; i < 5; i++) dm.recordDelta({ type: `d${i}` });
    dm.acknowledge('b', 3);
    const removed = dm.gc();
    expect(removed).toBe(3);
    expect(dm.getDeltasSince(0).length).toBe(2);
  });

  it('should respect max buffer size', () => {
    const dm = new DeltaStateManager('a', 5);
    for (let i = 0; i < 10; i++) dm.recordDelta({ type: `d${i}` });
    expect(dm.getDeltasSince(0).length).toBeLessThanOrEqual(5);
  });

  it('should limit batch size', () => {
    const dm = new DeltaStateManager('a');
    for (let i = 0; i < 50; i++) dm.recordDelta({ type: `d${i}` });
    const batch = dm.prepareBatch('peer-b', 10);
    expect(batch!.deltas.length).toBe(10);
  });

  it('should reset state', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    dm.acknowledge('b', 1);
    dm.reset();
    expect(dm.sequence).toBe(0);
    expect(dm.peers().length).toBe(0);
  });

  it('should return vector clock', () => {
    const dm = new DeltaStateManager('a');
    dm.recordDelta({ type: 'd1' });
    const vc = dm.vectorClock();
    expect(vc.get('a')).toBe(1);
  });
});