import { MerkleTree } from '../../src/merkle/merkle-tree';

describe('MerkleTree', () => {
  it('should build from data', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    expect(tree.root).toBeDefined();
    expect(tree.leafCount).toBe(4);
  });

  it('should have correct height', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    expect(tree.height).toBe(3);
  });

  it('should build single-element tree', () => {
    const tree = new MerkleTree(['a']);
    expect(tree.root).toBeDefined();
    expect(tree.leafCount).toBe(1);
    expect(tree.height).toBe(1);
  });

  it('should build odd-count tree', () => {
    const tree = new MerkleTree(['a', 'b', 'c']);
    expect(tree.root).toBeDefined();
    expect(tree.leafCount).toBe(3);
  });

  it('should produce deterministic root hash', () => {
    const t1 = new MerkleTree(['a', 'b', 'c', 'd']);
    const t2 = new MerkleTree(['a', 'b', 'c', 'd']);
    expect(t1.root).toBe(t2.root);
  });

  it('should produce different roots for different data', () => {
    const t1 = new MerkleTree(['a', 'b']);
    const t2 = new MerkleTree(['a', 'c']);
    expect(t1.root).not.toBe(t2.root);
  });

  it('should get leaf by index', () => {
    const tree = new MerkleTree(['x', 'y', 'z']);
    const leaf = tree.getLeaf(1);
    expect(leaf?.data).toBe('y');
  });

  it('should add a leaf and rebuild', () => {
    const tree = new MerkleTree(['a', 'b']);
    const oldRoot = tree.root;
    tree.addLeaf('c');
    expect(tree.leafCount).toBe(3);
    expect(tree.root).not.toBe(oldRoot);
  });

  it('should generate merkle proof', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    const proof = tree.proof(0);
    expect(proof).not.toBeNull();
    expect(proof!.leafHash).toBeDefined();
    expect(proof!.rootHash).toBe(tree.root);
    expect(proof!.siblings.length).toBeGreaterThan(0);
  });

  it('should verify valid proof', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    const proof = tree.proof(2)!;
    expect(tree.verify(proof)).toBe(true);
  });

  it('should reject invalid proof', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    const proof = tree.proof(0)!;
    proof.siblings[0].hash = 'tampered';
    expect(tree.verify(proof)).toBe(false);
  });

  it('should return null proof for invalid index', () => {
    const tree = new MerkleTree(['a']);
    expect(tree.proof(5)).toBeNull();
    expect(tree.proof(-1)).toBeNull();
  });

  it('should detect differences between trees', () => {
    const t1 = new MerkleTree(['a', 'b', 'c', 'd']);
    const t2 = new MerkleTree(['a', 'X', 'c', 'd']);
    const diff = t1.diff(t2);
    expect(diff).toContain(1);
    expect(diff.length).toBe(1);
  });

  it('should check equality', () => {
    const t1 = new MerkleTree(['a', 'b']);
    const t2 = new MerkleTree(['a', 'b']);
    expect(t1.equals(t2)).toBe(true);
  });

  it('should get nodes at a specific level', () => {
    const tree = new MerkleTree(['a', 'b', 'c', 'd']);
    expect(tree.level(0).length).toBe(4);
    expect(tree.level(1).length).toBe(2);
    expect(tree.level(2).length).toBe(1);
  });

  it('should list all hashes', () => {
    const tree = new MerkleTree(['a', 'b']);
    const hashes = tree.allHashes();
    expect(hashes.length).toBe(3);
  });

  it('should serialize and deserialize', () => {
    const original = new MerkleTree(['a', 'b', 'c', 'd']);
    const json = original.serialize();
    const restored = MerkleTree.deserialize(json);
    expect(restored.root).toBe(original.root);
    expect(restored.leafCount).toBe(4);
  });

  it('should handle empty tree', () => {
    const tree = new MerkleTree();
    expect(tree.root).toBeNull();
    expect(tree.leafCount).toBe(0);
    expect(tree.height).toBe(0);
  });

  it('should handle large tree', () => {
    const data = Array.from({ length: 100 }, (_, i) => `item-${i}`);
    const tree = new MerkleTree(data);
    expect(tree.leafCount).toBe(100);
    expect(tree.root).toBeDefined();
    const proof = tree.proof(50)!;
    expect(tree.verify(proof)).toBe(true);
  });
});