import {
  LatticeSyncError,
  CausalityViolationError,
  MergeConflictError,
  SerializationError,
  StorageError,
  BoundaryExceededError,
  InvalidOperationError,
  CompactionError,
  IntegrityError,
} from '../../src/core/errors';

describe('Error classes', () => {
  it('LatticeSyncError should have correct name', () => {
    const err = new LatticeSyncError('test');
    expect(err.name).toBe('LatticeSyncError');
    expect(err.message).toBe('test');
    expect(err instanceof Error).toBe(true);
  });

  it('CausalityViolationError should carry context', () => {
    const err = new CausalityViolationError('a', 'b', 5, 3);
    expect(err.sourceNode).toBe('a');
    expect(err.targetNode).toBe('b');
    expect(err.expectedVersion).toBe(5);
    expect(err.receivedVersion).toBe(3);
  });

  it('MergeConflictError should carry CRDT type', () => {
    const err = new MergeConflictError('or-set', ['a', 'b']);
    expect(err.crdtType).toBe('or-set');
    expect(err.conflictingNodes).toEqual(['a', 'b']);
  });

  it('SerializationError should carry data type', () => {
    const err = new SerializationError('g-counter', 'invalid');
    expect(err.dataType).toBe('g-counter');
  });

  it('StorageError should carry operation', () => {
    const err = new StorageError('write', 'disk full');
    expect(err.operation).toBe('write');
  });

  it('BoundaryExceededError should carry limits', () => {
    const err = new BoundaryExceededError(15, 10, 'upper');
    expect(err.currentValue).toBe(15);
    expect(err.limit).toBe(10);
  });

  it('InvalidOperationError should carry operation and reason', () => {
    const err = new InvalidOperationError('add', 'already removed');
    expect(err.operation).toBe('add');
    expect(err.reason).toBe('already removed');
  });

  it('CompactionError should have correct name', () => {
    const err = new CompactionError('not ready');
    expect(err.name).toBe('CompactionError');
  });

  it('IntegrityError should carry hashes', () => {
    const err = new IntegrityError('abc', 'def');
    expect(err.expectedHash).toBe('abc');
    expect(err.actualHash).toBe('def');
  });
});