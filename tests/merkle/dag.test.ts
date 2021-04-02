import { MerkleDAG } from '../../src/merkle/dag';

describe('MerkleDAG', () => {
  it('should start empty', () => {
    const dag = new MerkleDAG('a');
    expect(dag.size).toBe(0);
    expect(dag.tips().length).toBe(0);
  });

  it('should append a root node', () => {
    const dag = new MerkleDAG('a');
    const node = dag.append({ type: 'init' });
    expect(node.id).toContain('a:');
    expect(node.parents.length).toBe(0);
    expect(dag.size).toBe(1);
    expect(dag.roots()).toContain(node.id);
  });

  it('should chain nodes automatically', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    expect(n2.parents).toContain(n1.id);
    expect(dag.tips()).toContain(n2.id);
    expect(dag.tips()).not.toContain(n1.id);
  });

  it('should get node by id', () => {
    const dag = new MerkleDAG('a');
    const node = dag.append({ type: 'test' });
    expect(dag.get(node.id)).toBeDefined();
    expect(dag.has(node.id)).toBe(true);
    expect(dag.has('nonexistent')).toBe(false);
  });

  it('should track children', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    expect(dag.children(n1.id)).toContain(n2.id);
    expect(dag.parents(n2.id)).toContain(n1.id);
  });

  it('should find ancestors', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    const n3 = dag.append({ type: 'v3' });
    const ancestors = dag.ancestors(n3.id);
    expect(ancestors.has(n1.id)).toBe(true);
    expect(ancestors.has(n2.id)).toBe(true);
  });

  it('should find descendants', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    dag.append({ type: 'v2' });
    const n3 = dag.append({ type: 'v3' });
    const desc = dag.descendants(n1.id);
    expect(desc.has(n3.id)).toBe(true);
  });

  it('should check ancestor relationship', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    dag.append({ type: 'v2' });
    const n3 = dag.append({ type: 'v3' });
    expect(dag.isAncestor(n1.id, n3.id)).toBe(true);
    expect(dag.isAncestor(n3.id, n1.id)).toBe(false);
  });

  it('should find common ancestors', () => {
    const dag = new MerkleDAG('a');
    const root = dag.append({ type: 'root' });
    const b1 = dag.append({ type: 'b1' }, [root.id]);
    const b2 = dag.append({ type: 'b2' }, [root.id]);
    const common = dag.commonAncestors(b1.id, b2.id);
    expect(common).toContain(root.id);
  });

  it('should find lowest common ancestor', () => {
    const dag = new MerkleDAG('a');
    const root = dag.append({ type: 'root' });
    const mid = dag.append({ type: 'mid' }, [root.id]);
    const b1 = dag.append({ type: 'b1' }, [mid.id]);
    const b2 = dag.append({ type: 'b2' }, [mid.id]);
    const lca = dag.lowestCommonAncestor(b1.id, b2.id);
    expect(lca).toBe(mid.id);
  });

  it('should calculate depth', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    const n3 = dag.append({ type: 'v3' });
    expect(dag.depth(n1.id)).toBe(0);
    expect(dag.depth(n2.id)).toBe(1);
    expect(dag.depth(n3.id)).toBe(2);
  });

  it('should topological sort', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    const n3 = dag.append({ type: 'v3' });
    const sorted = dag.topologicalSort();
    const ids = sorted.map(n => n.id);
    expect(ids.indexOf(n1.id)).toBeLessThan(ids.indexOf(n2.id));
    expect(ids.indexOf(n2.id)).toBeLessThan(ids.indexOf(n3.id));
  });

  it('should merge two DAGs', () => {
    const a = new MerkleDAG('a');
    a.append({ type: 'a1' });
    const b = new MerkleDAG('b');
    b.append({ type: 'b1' });
    b.append({ type: 'b2' });
    const added = a.merge(b);
    expect(added).toBe(2);
    expect(a.size).toBe(3);
  });

  it('should verify node integrity', () => {
    const dag = new MerkleDAG('a');
    const node = dag.append({ type: 'test' });
    expect(dag.verify(node.id)).toBe(true);
  });

  it('should return stats', () => {
    const dag = new MerkleDAG('a');
    dag.append({ type: 'v1' });
    dag.append({ type: 'v2' });
    const stats = dag.stats();
    expect(stats.nodeCount).toBe(2);
    expect(stats.rootCount).toBe(1);
    expect(stats.tipCount).toBe(1);
    expect(stats.maxDepth).toBe(1);
  });

  it('should serialize and deserialize', () => {
    const dag = new MerkleDAG('a');
    dag.append({ type: 'v1' });
    dag.append({ type: 'v2' });
    const json = dag.serialize();
    const restored = MerkleDAG.deserialize('b', json);
    expect(restored.size).toBe(2);
  });

  it('should handle DAG with multiple parents', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' }, [n1.id]);
    const n3 = dag.append({ type: 'v3' }, [n1.id]);
    const merge = dag.append({ type: 'merge' }, [n2.id, n3.id]);
    expect(merge.parents.length).toBe(2);
    expect(dag.tips().length).toBe(1);
  });

  it('should return null LCA for unrelated nodes', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' }, []);
    const n2 = dag.append({ type: 'v2' }, []);
    const lca = dag.lowestCommonAncestor(n1.id, n2.id);
    expect(lca).toBeNull();
  });

  it('should cache depth and invalidate on append', () => {
    const dag = new MerkleDAG('a');
    const n1 = dag.append({ type: 'v1' });
    const n2 = dag.append({ type: 'v2' });
    expect(dag.depth(n2.id)).toBe(1);
    expect(dag.depth(n2.id)).toBe(1);
    const n3 = dag.append({ type: 'v3' });
    expect(dag.depth(n3.id)).toBe(2);
  });

  it('should return correct depth and stats for deep chain', () => {
    const dag = new MerkleDAG('a');
    let prev: string | undefined;
    for (let i = 0; i < 20; i++) {
      const n = dag.append({ type: `v${i}` }, prev ? [prev] : []);
      prev = n.id;
    }
    const stats = dag.stats();
    expect(stats.maxDepth).toBe(19);
    expect(stats.nodeCount).toBe(20);
  });

  it('should find LCA efficiently in branching DAG', () => {
    const dag = new MerkleDAG('a');
    const root = dag.append({ type: 'root' });
    const a1 = dag.append({ type: 'a1' }, [root.id]);
    const a2 = dag.append({ type: 'a2' }, [a1.id]);
    const b1 = dag.append({ type: 'b1' }, [root.id]);
    const b2 = dag.append({ type: 'b2' }, [b1.id]);
    expect(dag.lowestCommonAncestor(a2.id, b2.id)).toBe(root.id);
    expect(dag.lowestCommonAncestor(a2.id, a1.id)).toBe(a1.id);
  });
});