import { PeerRegistry } from '../../src/sync/peer-registry';

describe('PeerRegistry', () => {
  it('should register peers', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'localhost:8001');
    expect(r.size).toBe(1);
    expect(r.has('b')).toBe(true);
  });

  it('should unregister peers', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'localhost:8001');
    expect(r.unregister('b')).toBe(true);
    expect(r.size).toBe(0);
  });

  it('should get peer info', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'host:1', { role: 'worker' });
    const info = r.get('b');
    expect(info?.address).toBe('host:1');
    expect(info?.metadata.role).toBe('worker');
  });

  it('should list all peers', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'h1');
    r.register('c', 'h2');
    expect(r.all().length).toBe(2);
  });

  it('should heartbeat peer', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'h1');
    expect(r.heartbeat('b')).toBe(true);
    expect(r.heartbeat('unknown')).toBe(false);
  });

  it('should prune stale peers', (done) => {
    const r = new PeerRegistry('a');
    r.register('b', 'h1');
    setTimeout(() => {
      const pruned = r.pruneStale(1);
      expect(pruned).toBe(1);
      expect(r.size).toBe(0);
      done();
    }, 5);
  });

  it('should clear all peers', () => {
    const r = new PeerRegistry('a');
    r.register('b', 'h1');
    r.clear();
    expect(r.size).toBe(0);
  });
});