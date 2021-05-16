import { ConflictResolver, ConflictEntry } from '../../src/core/conflict-resolver';

describe('ConflictResolver', () => {
  it('should resolve with last-writer-wins', () => {
    const resolver = new ConflictResolver<string>('last-writer-wins');
    const result = resolver.resolve([
      { value: 'old', nodeId: 'a', timestamp: 100 },
      { value: 'new', nodeId: 'b', timestamp: 200 },
    ]);
    expect(result.winner.value).toBe('new');
    expect(result.strategy).toBe('last-writer-wins');
  });

  it('should resolve with first-writer-wins', () => {
    const resolver = new ConflictResolver<string>('first-writer-wins');
    const result = resolver.resolve([
      { value: 'first', nodeId: 'a', timestamp: 100 },
      { value: 'second', nodeId: 'b', timestamp: 200 },
    ]);
    expect(result.winner.value).toBe('first');
  });

  it('should resolve with highest-value using priority', () => {
    const resolver = new ConflictResolver<string>('highest-value');
    const result = resolver.resolve([
      { value: 'low', nodeId: 'a', timestamp: 100, priority: 1 },
      { value: 'high', nodeId: 'b', timestamp: 50, priority: 10 },
    ]);
    expect(result.winner.value).toBe('high');
  });

  it('should resolve with custom function', () => {
    const resolver = new ConflictResolver<number>('custom', (candidates) => {
      return candidates.reduce((a, b) => a.value > b.value ? a : b);
    });
    const result = resolver.resolve([
      { value: 3, nodeId: 'a', timestamp: 100 },
      { value: 7, nodeId: 'b', timestamp: 50 },
      { value: 5, nodeId: 'c', timestamp: 200 },
    ]);
    expect(result.winner.value).toBe(7);
  });

  it('should break LWW ties by nodeId', () => {
    const resolver = new ConflictResolver<string>('last-writer-wins');
    const result = resolver.resolve([
      { value: 'from-a', nodeId: 'a', timestamp: 100 },
      { value: 'from-b', nodeId: 'b', timestamp: 100 },
    ]);
    expect(result.winner.nodeId).toBe('b');
  });

  it('should handle single candidate', () => {
    const resolver = new ConflictResolver<string>();
    const result = resolver.resolve([
      { value: 'only', nodeId: 'a', timestamp: 100 },
    ]);
    expect(result.winner.value).toBe('only');
    expect(result.candidateCount).toBe(1);
  });

  it('should throw on empty candidates', () => {
    const resolver = new ConflictResolver<string>();
    expect(() => resolver.resolve([])).toThrow('Cannot resolve empty');
  });

  it('should track resolution count', () => {
    const resolver = new ConflictResolver<string>();
    resolver.resolve([{ value: 'a', nodeId: 'a', timestamp: 1 }]);
    resolver.resolve([{ value: 'b', nodeId: 'b', timestamp: 2 }]);
    expect(resolver.resolutionCount).toBe(2);
    resolver.reset();
    expect(resolver.resolutionCount).toBe(0);
  });

  it('should resolveTwo as shorthand', () => {
    const resolver = new ConflictResolver<string>('last-writer-wins');
    const winner = resolver.resolveTwo(
      { value: 'old', nodeId: 'a', timestamp: 100 },
      { value: 'new', nodeId: 'b', timestamp: 200 },
    );
    expect(winner.value).toBe('new');
  });
});