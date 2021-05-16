import { TopologyManager } from '../../src/sync/topology';

describe('TopologyManager', () => {
  it('should add and remove nodes', () => {
    const topo = new TopologyManager();
    topo.addNode('a');
    topo.addNode('b');
    expect(topo.nodeCount).toBe(2);
    topo.removeNode('a');
    expect(topo.nodeCount).toBe(1);
  });

  it('should add and remove edges', () => {
    const topo = new TopologyManager();
    topo.addNode('a');
    topo.addNode('b');
    topo.addEdge('a', 'b');
    expect(topo.hasEdge('a', 'b')).toBe(true);
    expect(topo.neighbors('a')).toContain('b');
    topo.removeEdge('a', 'b');
    expect(topo.hasEdge('a', 'b')).toBe(false);
  });

  it('should build full mesh topology', () => {
    const topo = new TopologyManager();
    topo.buildFullMesh(['a', 'b', 'c', 'd']);
    expect(topo.nodeCount).toBe(4);
    expect(topo.edgeCount).toBe(6);
    expect(topo.degree('a')).toBe(3);
  });

  it('should build ring topology', () => {
    const topo = new TopologyManager();
    topo.buildRing(['a', 'b', 'c', 'd']);
    expect(topo.edgeCount).toBe(4);
    expect(topo.degree('a')).toBe(2);
  });

  it('should build star topology', () => {
    const topo = new TopologyManager();
    topo.buildStar('center', ['a', 'b', 'c']);
    expect(topo.nodeCount).toBe(4);
    expect(topo.degree('center')).toBe(3);
    expect(topo.degree('a')).toBe(1);
  });

  it('should find shortest path', () => {
    const topo = new TopologyManager();
    topo.buildRing(['a', 'b', 'c', 'd', 'e']);
    const path = topo.shortestPath('a', 'c');
    expect(path).not.toBeNull();
    expect(path!.length).toBeLessThanOrEqual(3);
    expect(path![0]).toBe('a');
    expect(path![path!.length - 1]).toBe('c');
  });

  it('should check connectivity', () => {
    const topo = new TopologyManager();
    topo.buildFullMesh(['a', 'b', 'c']);
    expect(topo.isConnected()).toBe(true);
  });

  it('should detect disconnected graph', () => {
    const topo = new TopologyManager();
    topo.addNode('a');
    topo.addNode('b');
    topo.addNode('c');
    topo.addEdge('a', 'b');
    expect(topo.isConnected()).toBe(false);
  });

  it('should handle self-path', () => {
    const topo = new TopologyManager();
    topo.addNode('a');
    expect(topo.shortestPath('a', 'a')).toEqual(['a']);
  });

  it('should clean up edges on node removal', () => {
    const topo = new TopologyManager();
    topo.buildFullMesh(['a', 'b', 'c']);
    topo.removeNode('b');
    expect(topo.neighbors('a')).not.toContain('b');
    expect(topo.edgeCount).toBe(1);
  });
});