import { hashData, hashPair, combineHashes } from './hash';
import { IntegrityError } from '../core/errors';

export interface MerkleNode {
  hash: string;
  left: MerkleNode | null;
  right: MerkleNode | null;
  data: string | null;
  index: number;
  level: number;
}

export interface MerkleProof {
  leafHash: string;
  siblings: Array<{ hash: string; position: 'left' | 'right' }>;
  rootHash: string;
}

export class MerkleTree {
  private _leaves: MerkleNode[];
  private _root: MerkleNode | null;
  private _levels: MerkleNode[][];

  constructor(data?: string[]) {
    this._leaves = [];
    this._root = null;
    this._levels = [];
    if (data && data.length > 0) {
      this.build(data);
    }
  }

  get root(): string | null {
    return this._root?.hash ?? null;
  }

  get leafCount(): number {
    return this._leaves.length;
  }

  get height(): number {
    return this._levels.length;
  }

  build(data: string[]): void {
    if (data.length === 0) {
      this._root = null;
      this._leaves = [];
      this._levels = [];
      return;
    }

    this._leaves = data.map((d, i) => ({
      hash: hashData(d),
      left: null,
      right: null,
      data: d,
      index: i,
      level: 0,
    }));

    let currentLevel = [...this._leaves];
    this._levels = [currentLevel];

    let levelNum = 1;
    while (currentLevel.length > 1) {
      const nextLevel: MerkleNode[] = [];
      for (let i = 0; i < currentLevel.length; i += 2) {
        const left = currentLevel[i];
        const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;
        const parentHash = hashPair(left.hash, right.hash);
        nextLevel.push({
          hash: parentHash,
          left,
          right: i + 1 < currentLevel.length ? right : null,
          data: null,
          index: Math.floor(i / 2),
          level: levelNum,
        });
      }
      this._levels.push(nextLevel);
      currentLevel = nextLevel;
      levelNum++;
    }

    this._root = currentLevel[0] ?? null;
  }

  addLeaf(data: string): void {
    const newLeaf: MerkleNode = {
      hash: hashData(data),
      left: null,
      right: null,
      data,
      index: this._leaves.length,
      level: 0,
    };
    this._leaves.push(newLeaf);
    this._rebuildFromLeaves();
  }

  private _rebuildFromLeaves(): void {
    let currentLevel = [...this._leaves];
    this._levels = [currentLevel];
    let levelNum = 1;
    while (currentLevel.length > 1) {
      const nextLevel: MerkleNode[] = [];
      for (let i = 0; i < currentLevel.length; i += 2) {
        const left = currentLevel[i];
        const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;
        const parentHash = hashPair(left.hash, right.hash);
        nextLevel.push({
          hash: parentHash,
          left,
          right: i + 1 < currentLevel.length ? right : null,
          data: null,
          index: Math.floor(i / 2),
          level: levelNum,
        });
      }
      this._levels.push(nextLevel);
      currentLevel = nextLevel;
      levelNum++;
    }
    this._root = currentLevel[0] ?? null;
  }

  getLeaf(index: number): MerkleNode | undefined {
    return this._leaves[index];
  }

  proof(index: number): MerkleProof | null {
    if (index < 0 || index >= this._leaves.length || !this._root) return null;

    const siblings: MerkleProof['siblings'] = [];
    let currentIndex = index;

    for (let level = 0; level < this._levels.length - 1; level++) {
      const nodes = this._levels[level];
      const isLeft = currentIndex % 2 === 0;
      const siblingIndex = isLeft ? currentIndex + 1 : currentIndex - 1;

      if (siblingIndex < nodes.length) {
        siblings.push({
          hash: nodes[siblingIndex].hash,
          position: isLeft ? 'right' : 'left',
        });
      } else {
        siblings.push({
          hash: nodes[currentIndex].hash,
          position: 'right',
        });
      }

      currentIndex = Math.floor(currentIndex / 2);
    }

    return {
      leafHash: this._leaves[index].hash,
      siblings,
      rootHash: this._root.hash,
    };
  }

  verify(proof: MerkleProof): boolean {
    let currentHash = proof.leafHash;
    for (const sibling of proof.siblings) {
      if (sibling.position === 'right') {
        currentHash = hashPair(currentHash, sibling.hash);
      } else {
        currentHash = hashPair(sibling.hash, currentHash);
      }
    }
    return currentHash === proof.rootHash;
  }

  diff(other: MerkleTree): number[] {
    const differences: number[] = [];
    const maxLeaves = Math.max(this._leaves.length, other._leaves.length);

    for (let i = 0; i < maxLeaves; i++) {
      const localLeaf = this._leaves[i];
      const remoteLeaf = other._leaves[i];
      if (!localLeaf || !remoteLeaf || localLeaf.hash !== remoteLeaf.hash) {
        differences.push(i);
      }
    }
    return differences;
  }

  equals(other: MerkleTree): boolean {
    return this.root === other.root;
  }

  level(n: number): MerkleNode[] {
    return this._levels[n] ?? [];
  }

  allHashes(): string[] {
    const hashes: string[] = [];
    for (const level of this._levels) {
      for (const node of level) hashes.push(node.hash);
    }
    return hashes;
  }

  serialize(): string {
    const data = this._leaves.map(l => l.data);
    return JSON.stringify({ data, root: this._root?.hash ?? null });
  }

  static deserialize(json: string): MerkleTree {
    const parsed = JSON.parse(json);
    return new MerkleTree(parsed.data);
  }
}