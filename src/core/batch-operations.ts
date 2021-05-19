import { NodeId, CRDTState, OperationType } from './types';
import { CRDTEventEmitter, CRDTEvent } from './observable';

export interface BatchOperation {
  type: OperationType;
  key?: string;
  value?: unknown;
}

export interface BatchResult {
  applied: number;
  failed: number;
  errors: Array<{ index: number; error: string }>;
  durationMs: number;
}

export class BatchProcessor {
  private _nodeId: NodeId;
  private _events: CRDTEventEmitter;
  private _totalBatches: number;
  private _totalOperations: number;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._events = new CRDTEventEmitter();
    this._totalBatches = 0;
    this._totalOperations = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get totalBatches(): number {
    return this._totalBatches;
  }

  get totalOperations(): number {
    return this._totalOperations;
  }

  execute(operations: BatchOperation[], applyFn: (op: BatchOperation) => void): BatchResult {
    const start = Date.now();
    let applied = 0;
    let failed = 0;
    const errors: Array<{ index: number; error: string }> = [];

    for (let i = 0; i < operations.length; i++) {
      try {
        applyFn(operations[i]);
        applied++;
      } catch (err) {
        failed++;
        errors.push({ index: i, error: (err as Error).message });
      }
    }

    this._totalBatches++;
    this._totalOperations += applied;

    if (applied > 0) {
      this._events.emit({
        type: 'change',
        source: this._nodeId,
        timestamp: Date.now(),
        metadata: { batchSize: operations.length, applied, failed },
      });
    }

    return {
      applied,
      failed,
      errors,
      durationMs: Date.now() - start,
    };
  }

  executeWithRollback(
    operations: BatchOperation[],
    applyFn: (op: BatchOperation) => void,
    rollbackFn: () => void
  ): BatchResult {
    const start = Date.now();
    try {
      for (let i = 0; i < operations.length; i++) {
        applyFn(operations[i]);
      }
      this._totalBatches++;
      this._totalOperations += operations.length;
      return {
        applied: operations.length,
        failed: 0,
        errors: [],
        durationMs: Date.now() - start,
      };
    } catch (err) {
      rollbackFn();
      return {
        applied: 0,
        failed: operations.length,
        errors: [{ index: 0, error: (err as Error).message }],
        durationMs: Date.now() - start,
      };
    }
  }

  on(type: 'change', handler: (event: CRDTEvent) => void): () => void {
    return this._events.on(type, handler);
  }

  reset(): void {
    this._totalBatches = 0;
    this._totalOperations = 0;
  }
}