export class LatticeSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LatticeSyncError';
  }
}

export class CausalityViolationError extends LatticeSyncError {
  readonly sourceNode: string;
  readonly targetNode: string;
  readonly expectedVersion: number;
  readonly receivedVersion: number;

  constructor(source: string, target: string, expected: number, received: number) {
    super(
      `Causality violation: expected version >= ${expected} from node ${source} ` +
      `at node ${target}, but received ${received}`
    );
    this.name = 'CausalityViolationError';
    this.sourceNode = source;
    this.targetNode = target;
    this.expectedVersion = expected;
    this.receivedVersion = received;
  }
}

export class MergeConflictError extends LatticeSyncError {
  readonly crdtType: string;
  readonly conflictingNodes: string[];

  constructor(crdtType: string, nodes: string[]) {
    super(`Merge conflict in ${crdtType} between nodes: ${nodes.join(', ')}`);
    this.name = 'MergeConflictError';
    this.crdtType = crdtType;
    this.conflictingNodes = nodes;
  }
}

export class SerializationError extends LatticeSyncError {
  readonly dataType: string;

  constructor(dataType: string, reason: string) {
    super(`Serialization error for ${dataType}: ${reason}`);
    this.name = 'SerializationError';
    this.dataType = dataType;
  }
}

export class StorageError extends LatticeSyncError {
  readonly operation: string;

  constructor(operation: string, reason: string) {
    super(`Storage error during ${operation}: ${reason}`);
    this.name = 'StorageError';
    this.operation = operation;
  }
}

export class BoundaryExceededError extends LatticeSyncError {
  readonly currentValue: number;
  readonly limit: number;

  constructor(current: number, limit: number, direction: 'upper' | 'lower') {
    super(
      `Boundary exceeded: value ${current} hit ${direction} limit ${limit}`
    );
    this.name = 'BoundaryExceededError';
    this.currentValue = current;
    this.limit = limit;
  }
}

export class InvalidOperationError extends LatticeSyncError {
  readonly operation: string;
  readonly reason: string;

  constructor(operation: string, reason: string) {
    super(`Invalid operation '${operation}': ${reason}`);
    this.name = 'InvalidOperationError';
    this.operation = operation;
    this.reason = reason;
  }
}

export class CompactionError extends LatticeSyncError {
  constructor(reason: string) {
    super(`Compaction failed: ${reason}`);
    this.name = 'CompactionError';
  }
}

export class IntegrityError extends LatticeSyncError {
  readonly expectedHash: string;
  readonly actualHash: string;

  constructor(expected: string, actual: string) {
    super(`Integrity check failed: expected ${expected}, got ${actual}`);
    this.name = 'IntegrityError';
    this.expectedHash = expected;
    this.actualHash = actual;
  }
}