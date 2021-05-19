import { BatchProcessor } from '../../src/core/batch-operations';

describe('BatchProcessor', () => {
  it('should execute batch operations', () => {
    const bp = new BatchProcessor('node-1');
    const results: number[] = [];
    const result = bp.execute(
      [{ type: 'set', key: 'a', value: 1 }, { type: 'set', key: 'b', value: 2 }],
      (op) => results.push(op.value as number)
    );
    expect(result.applied).toBe(2);
    expect(result.failed).toBe(0);
    expect(results).toEqual([1, 2]);
  });

  it('should handle partial failures', () => {
    const bp = new BatchProcessor('node-1');
    const result = bp.execute(
      [{ type: 'set', key: 'a' }, { type: 'set', key: 'b' }, { type: 'set', key: 'c' }],
      (op) => { if (op.key === 'b') throw new Error('fail'); }
    );
    expect(result.applied).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.errors[0].index).toBe(1);
  });

  it('should rollback on failure', () => {
    const bp = new BatchProcessor('node-1');
    let rolledBack = false;
    const result = bp.executeWithRollback(
      [{ type: 'set', key: 'a' }, { type: 'set', key: 'b' }],
      (op) => { if (op.key === 'b') throw new Error('fail'); },
      () => { rolledBack = true; }
    );
    expect(result.applied).toBe(0);
    expect(result.failed).toBe(2);
    expect(rolledBack).toBe(true);
  });

  it('should emit change events on success', () => {
    const bp = new BatchProcessor('node-1');
    const events: any[] = [];
    bp.on('change', (e) => events.push(e));
    bp.execute([{ type: 'set' }], () => {});
    expect(events).toHaveLength(1);
  });

  it('should track total batches and operations', () => {
    const bp = new BatchProcessor('node-1');
    bp.execute([{ type: 'set' }, { type: 'set' }], () => {});
    bp.execute([{ type: 'set' }], () => {});
    expect(bp.totalBatches).toBe(2);
    expect(bp.totalOperations).toBe(3);
  });

  it('should reset counters', () => {
    const bp = new BatchProcessor('node-1');
    bp.execute([{ type: 'set' }], () => {});
    bp.reset();
    expect(bp.totalBatches).toBe(0);
  });

  it('should succeed rollback batch on no error', () => {
    const bp = new BatchProcessor('node-1');
    const result = bp.executeWithRollback(
      [{ type: 'set', key: 'a' }, { type: 'set', key: 'b' }],
      () => {},
      () => {}
    );
    expect(result.applied).toBe(2);
    expect(result.failed).toBe(0);
  });
});