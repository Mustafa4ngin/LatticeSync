import { DEFAULT_CONFIG, mergeConfig } from '../../src/core/config';

describe('Config', () => {
  it('should have default values', () => {
    expect(DEFAULT_CONFIG.syncBatchSize).toBe(100);
    expect(DEFAULT_CONFIG.merkleHashAlgorithm).toBe('fnv1a');
  });

  it('should merge overrides', () => {
    const cfg = mergeConfig({ syncBatchSize: 50 });
    expect(cfg.syncBatchSize).toBe(50);
    expect(cfg.maxHistorySize).toBe(DEFAULT_CONFIG.maxHistorySize);
  });
});