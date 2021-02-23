import { AntiEntropyProtocol } from '../../src/sync/anti-entropy';
import { DeltaStateManager } from '../../src/sync/delta-state';

describe('AntiEntropyProtocol', () => {
  let dm: DeltaStateManager;
  let protocol: AntiEntropyProtocol;

  beforeEach(() => {
    dm = new DeltaStateManager('node-a');
    protocol = new AntiEntropyProtocol('node-a', dm);
  });

  it('should start with no peers', () => {
    expect(protocol.peerCount()).toBe(0);
  });

  it('should add and remove peers', () => {
    protocol.addPeer('b');
    expect(protocol.hasPeer('b')).toBe(true);
    expect(protocol.peerCount()).toBe(1);
    protocol.removePeer('b');
    expect(protocol.hasPeer('b')).toBe(false);
  });

  it('should not duplicate peers', () => {
    protocol.addPeer('b');
    protocol.addPeer('b');
    expect(protocol.peerCount()).toBe(1);
  });

  it('should get peer info', () => {
    protocol.addPeer('b');
    const peer = protocol.getPeer('b');
    expect(peer?.nodeId).toBe('b');
    expect(peer?.status).toBe('idle');
  });

  it('should return undefined for unknown peer', () => {
    expect(protocol.getPeer('unknown')).toBeUndefined();
  });

  it('should list all peers', () => {
    protocol.addPeer('b');
    protocol.addPeer('c');
    const peers = protocol.allPeers();
    expect(peers.length).toBe(2);
  });

  it('should initiate sync round', () => {
    protocol.addPeer('b');
    const round = protocol.initiateSyncRound('b');
    expect(round).not.toBeNull();
    expect(round!.peer).toBe('b');
    expect(round!.status).toBe('syncing');
  });

  it('should reject sync with unknown peer', () => {
    expect(protocol.initiateSyncRound('unknown')).toBeNull();
  });

  it('should respect max concurrent syncs', () => {
    protocol.addPeer('b');
    protocol.addPeer('c');
    protocol.addPeer('d');
    protocol.addPeer('e');
    protocol.initiateSyncRound('b');
    protocol.initiateSyncRound('c');
    protocol.initiateSyncRound('d');
    expect(protocol.initiateSyncRound('e')).toBeNull();
    expect(protocol.activeSyncCount()).toBe(3);
  });

  it('should complete sync round successfully', () => {
    protocol.addPeer('b');
    dm.recordDelta({ type: 'd1' });
    const round = protocol.initiateSyncRound('b')!;
    protocol.completeSyncRound(round.roundId, true);
    const peer = protocol.getPeer('b');
    expect(peer?.status).toBe('idle');
    expect(peer?.syncCount).toBe(1);
  });

  it('should complete sync round with error', () => {
    protocol.addPeer('b');
    const round = protocol.initiateSyncRound('b')!;
    protocol.completeSyncRound(round.roundId, false);
    expect(protocol.getPeer('b')?.status).toBe('error');
  });

  it('should select sync target based on pending deltas', () => {
    protocol.addPeer('b');
    protocol.addPeer('c');
    dm.recordDelta({ type: 'd1' });
    dm.acknowledge('c', 1);
    const target = protocol.selectSyncTarget();
    expect(target).toBe('b');
  });

  it('should return null when no sync target available', () => {
    expect(protocol.selectSyncTarget()).toBeNull();
  });

  it('should track bloom filter', () => {
    protocol.bloomAdd('item-1');
    protocol.bloomAdd('item-2');
    expect(protocol.bloomMayContain('item-1')).toBe(true);
    expect(protocol.bloomMayContain('item-2')).toBe(true);
    expect(protocol.bloomFillRatio()).toBeGreaterThan(0);
  });

  it('should reset bloom filter', () => {
    protocol.bloomAdd('x');
    protocol.bloomReset();
    expect(protocol.bloomFillRatio()).toBe(0);
  });

  it('should return round history', () => {
    protocol.addPeer('b');
    const round = protocol.initiateSyncRound('b')!;
    protocol.completeSyncRound(round.roundId, true);
    const history = protocol.roundHistory();
    expect(history.length).toBe(1);
    expect(history[0].status).toBe('complete');
  });

  it('should detect stale peers', (done) => {
    protocol.addPeer('b');
    const round = protocol.initiateSyncRound('b')!;
    protocol.completeSyncRound(round.roundId, true);
    setTimeout(() => {
      const stale = protocol.stalePeers(1);
      expect(stale).toContain('b');
      done();
    }, 5);
  });

  it('should return config', () => {
    const cfg = protocol.config();
    expect(cfg.maxBatchSize).toBe(100);
    expect(cfg.maxConcurrentSyncs).toBe(3);
  });

  it('should prepare sync batch through delta manager', () => {
    protocol.addPeer('b');
    dm.recordDelta({ type: 'd1' });
    const batch = protocol.prepareSyncBatch('b');
    expect(batch).not.toBeNull();
    expect(batch!.deltas.length).toBe(1);
  });

  it('should calculate average round trip', () => {
    protocol.addPeer('b');
    const round = protocol.initiateSyncRound('b')!;
    protocol.completeSyncRound(round.roundId, true);
    expect(protocol.averageRoundTrip()).toBeGreaterThanOrEqual(0);
  });
});