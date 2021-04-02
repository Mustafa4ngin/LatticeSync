import { NodeId, CRDTState } from '../core/types';
import { hashData, combineHashes } from './hash';

export interface DAGNode {
  id: string;
  hash: string;
  parents: string[];
  author: NodeId;
  timestamp: number;
  payload: CRDTState;
}

export interface DAGStats {
  nodeCount: number;
  edgeCount: number;
  rootCount: number;
  tipCount: number;
  maxDepth: number;
}

export class MerkleDAG {
  private _nodes: Map<string, DAGNode>;
  private _children: Map<string, Set<string>>;
  private _tips: Set<string>;
  private _roots: Set<string>;
  private _nodeId: NodeId;
  private _counter: number;
  private _depthCache: Map<string, number>;

  constructor(nodeId: NodeId) {
    this._nodes = new Map();
    this._children = new Map();
    this._tips = new Set();
    this._roots = new Set();
    this._nodeId = nodeId;
    this._counter = 0;
    this._depthCache = new Map();
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get size(): number {
    return this._nodes.size;
  }

  append(payload: CRDTState, parents?: string[]): DAGNode {
    this._counter++;
    const parentIds = parents ?? [...this._tips];
    const parentHashes = parentIds.map(id => this._nodes.get(id)?.hash ?? '');
    const contentHash = hashData(payload);
    const nodeHash = combineHashes([contentHash, ...parentHashes]);

    const id = `${this._nodeId}:${this._counter}`;
    const node: DAGNode = {
      id,
      hash: nodeHash,
      parents: parentIds,
      author: this._nodeId,
      timestamp: Date.now(),
      payload,
    };

    this._nodes.set(id, node);
    for (const pid of parentIds) {
      this._tips.delete(pid);
      if (!this._children.has(pid)) this._children.set(pid, new Set());
      this._children.get(pid)!.add(id);
    }
    this._tips.add(id);
    this._depthCache.clear();

    if (parentIds.length === 0) {
      this._roots.add(id);
    }

    return node;
  }

  get(id: string): DAGNode | undefined {
    return this._nodes.get(id);
  }

  has(id: string): boolean {
    return this._nodes.has(id);
  }

  tips(): string[] {
    return [...this._tips];
  }

  roots(): string[] {
    return [...this._roots];
  }

  children(id: string): string[] {
    return [...(this._children.get(id) ?? [])];
  }

  parents(id: string): string[] {
    return this._nodes.get(id)?.parents ?? [];
  }

  ancestors(id: string): Set<string> {
    const visited = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      const current = stack.pop()!;
      const node = this._nodes.get(current);
      if (!node) continue;
      for (const parent of node.parents) {
        if (!visited.has(parent)) {
          visited.add(parent);
          stack.push(parent);
        }
      }
    }
    return visited;
  }

  descendants(id: string): Set<string> {
    const visited = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      const current = stack.pop()!;
      const kids = this._children.get(current);
      if (!kids) continue;
      for (const child of kids) {
        if (!visited.has(child)) {
          visited.add(child);
          stack.push(child);
        }
      }
    }
    return visited;
  }

  isAncestor(potentialAncestor: string, node: string): boolean {
    return this.ancestors(node).has(potentialAncestor);
  }

  commonAncestors(a: string, b: string): string[] {
    const ancestorsA = this.ancestors(a);
    ancestorsA.add(a);
    const ancestorsB = this.ancestors(b);
    ancestorsB.add(b);
    const common: string[] = [];
    for (const id of ancestorsA) {
      if (ancestorsB.has(id)) common.push(id);
    }
    return common;
  }

  lowestCommonAncestor(a: string, b: string): string | null {
    const common = this.commonAncestors(a, b);
    if (common.length === 0) return null;
    let best = common[0];
    let bestDepth = this._depth(best);
    for (let i = 1; i < common.length; i++) {
      const depth = this._depth(common[i]);
      if (depth > bestDepth) {
        best = common[i];
        bestDepth = depth;
      }
    }
    return best;
  }

  depth(id: string): number {
    return this._depth(id);
  }

  topologicalSort(): DAGNode[] {
    const visited = new Set<string>();
    const result: DAGNode[] = [];

    const visit = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      const node = this._nodes.get(id);
      if (!node) return;
      for (const parent of node.parents) {
        visit(parent);
      }
      result.push(node);
    };

    for (const tip of this._tips) {
      visit(tip);
    }
    for (const id of this._nodes.keys()) {
      visit(id);
    }
    return result;
  }

  merge(remote: MerkleDAG): number {
    let added = 0;
    const sorted = remote.topologicalSort();
    for (const node of sorted) {
      if (!this._nodes.has(node.id)) {
        this._nodes.set(node.id, { ...node });
        for (const pid of node.parents) {
          if (!this._children.has(pid)) this._children.set(pid, new Set());
          this._children.get(pid)!.add(node.id);
        }
        if (node.parents.length === 0) {
          this._roots.add(node.id);
        }
        added++;
      }
    }
    this._recomputeTips();
    this._depthCache.clear();
    return added;
  }

  verify(id: string): boolean {
    const node = this._nodes.get(id);
    if (!node) return false;
    const parentHashes = node.parents.map(pid => this._nodes.get(pid)?.hash ?? '');
    const contentHash = hashData(node.payload);
    const expectedHash = combineHashes([contentHash, ...parentHashes]);
    return expectedHash === node.hash;
  }

  stats(): DAGStats {
    let edgeCount = 0;
    for (const node of this._nodes.values()) {
      edgeCount += node.parents.length;
    }
    let maxDepth = 0;
    for (const tip of this._tips) {
      maxDepth = Math.max(maxDepth, this._depth(tip));
    }
    return {
      nodeCount: this._nodes.size,
      edgeCount,
      rootCount: this._roots.size,
      tipCount: this._tips.size,
      maxDepth,
    };
  }

  serialize(): string {
    return JSON.stringify([...this._nodes.values()]);
  }

  static deserialize(nodeId: NodeId, data: string): MerkleDAG {
    const dag = new MerkleDAG(nodeId);
    const nodes: DAGNode[] = JSON.parse(data);
    for (const node of nodes) {
      dag._nodes.set(node.id, node);
      for (const pid of node.parents) {
        if (!dag._children.has(pid)) dag._children.set(pid, new Set());
        dag._children.get(pid)!.add(node.id);
      }
      if (node.parents.length === 0) {
        dag._roots.add(node.id);
      }
    }
    dag._recomputeTips();
    dag._depthCache.clear();
    return dag;
  }

  private _depth(id: string): number {
    const cached = this._depthCache.get(id);
    if (cached !== undefined) return cached;
    const node = this._nodes.get(id);
    if (!node || node.parents.length === 0) {
      this._depthCache.set(id, 0);
      return 0;
    }
    let maxParentDepth = 0;
    for (const pid of node.parents) {
      const d = this._depth(pid);
      if (d > maxParentDepth) maxParentDepth = d;
    }
    const depth = maxParentDepth + 1;
    this._depthCache.set(id, depth);
    return depth;
  }

  private _recomputeTips(): void {
    this._tips.clear();
    const hasChildren = new Set<string>();
    for (const children of this._children.values()) {
      for (const child of children) hasChildren.add(child);
    }
    for (const id of this._nodes.keys()) {
      if (!this._children.has(id) || this._children.get(id)!.size === 0) {
        this._tips.add(id);
      }
    }
  }
}