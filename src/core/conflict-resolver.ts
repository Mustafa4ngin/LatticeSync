import { NodeId } from './types';

export type ResolutionStrategy = 'last-writer-wins' | 'first-writer-wins' | 'highest-value' | 'custom';

export interface ConflictEntry<T> {
  value: T;
  nodeId: NodeId;
  timestamp: number;
  priority?: number;
}

export interface ConflictResult<T> {
  winner: ConflictEntry<T>;
  strategy: ResolutionStrategy;
  candidateCount: number;
}

export type CustomResolver<T> = (candidates: ConflictEntry<T>[]) => ConflictEntry<T>;

export class ConflictResolver<T> {
  private _strategy: ResolutionStrategy;
  private _customFn: CustomResolver<T> | null;
  private _resolutionCount: number;

  constructor(strategy: ResolutionStrategy = 'last-writer-wins', customFn?: CustomResolver<T>) {
    this._strategy = strategy;
    this._customFn = customFn ?? null;
    this._resolutionCount = 0;
  }

  get strategy(): ResolutionStrategy {
    return this._strategy;
  }

  get resolutionCount(): number {
    return this._resolutionCount;
  }

  resolve(candidates: ConflictEntry<T>[]): ConflictResult<T> {
    if (candidates.length === 0) {
      throw new Error('Cannot resolve empty candidate list');
    }
    if (candidates.length === 1) {
      this._resolutionCount++;
      return { winner: candidates[0], strategy: this._strategy, candidateCount: 1 };
    }

    let winner: ConflictEntry<T>;

    switch (this._strategy) {
      case 'last-writer-wins':
        winner = candidates.reduce((a, b) =>
          b.timestamp > a.timestamp ? b :
          b.timestamp === a.timestamp && b.nodeId > a.nodeId ? b : a
        );
        break;

      case 'first-writer-wins':
        winner = candidates.reduce((a, b) =>
          b.timestamp < a.timestamp ? b :
          b.timestamp === a.timestamp && b.nodeId < a.nodeId ? b : a
        );
        break;

      case 'highest-value':
        winner = candidates.reduce((a, b) => {
          const pa = a.priority ?? 0;
          const pb = b.priority ?? 0;
          return pb > pa ? b : a;
        });
        break;

      case 'custom':
        if (!this._customFn) throw new Error('Custom strategy requires a resolver function');
        winner = this._customFn(candidates);
        break;

      default:
        winner = candidates[0];
    }

    this._resolutionCount++;
    return { winner, strategy: this._strategy, candidateCount: candidates.length };
  }

  resolveTwo(a: ConflictEntry<T>, b: ConflictEntry<T>): ConflictEntry<T> {
    return this.resolve([a, b]).winner;
  }

  reset(): void {
    this._resolutionCount = 0;
  }
}