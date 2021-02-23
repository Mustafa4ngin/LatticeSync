export interface LatticeSyncConfig {
  defaultNodeId: string;
  maxHistorySize: number;
  maxSnapshotCount: number;
  walFlushThreshold: number;
  compactionTombstoneAge: number;
  syncBatchSize: number;
  syncMaxConcurrent: number;
  bloomFilterSize: number;
  merkleHashAlgorithm: 'fnv1a';
}

export const DEFAULT_CONFIG: LatticeSyncConfig = {
  defaultNodeId: 'node-0',
  maxHistorySize: 1000,
  maxSnapshotCount: 100,
  walFlushThreshold: 100,
  compactionTombstoneAge: 3600000,
  syncBatchSize: 100,
  syncMaxConcurrent: 3,
  bloomFilterSize: 1024,
  merkleHashAlgorithm: 'fnv1a',
};

export function mergeConfig(overrides: Partial<LatticeSyncConfig>): LatticeSyncConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}