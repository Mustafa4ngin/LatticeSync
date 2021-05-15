import { NodeId } from '../core/types';

export interface TopologyNode {
  nodeId: NodeId;
  neighbors: Set<NodeId>;
  metadata: Record<string, string>;
  joinedAt: number;
}

export type TopologyType = 'full-mesh' | 'ring' | 'star' | 'custom';

export class TopologyManager {
  private _nodes: Map<NodeId, TopologyNode>;
  private _edges: Map<string, { from: NodeId; to: NodeId; weight: number }>;

  constructor() {
    this._nodes = new Map();
    this._edges = new Map();
  }

  addNode(nodeId: NodeId, metadata?: Record<string, string>): void {
    if (this._nodes.has(nodeId)) return;
    this._nodes.set(nodeId, {
      nodeId,
      neighbors: new Set(),
      metadata: metadata ?? {},
      joinedAt: Date.now(),
    });
  }

  removeNode(nodeId: NodeId): boolean {
    const node = this._nodes.get(nodeId);
    if (!node) return false;
    for (const neighbor of node.neighbors) {
      const nNode = this._nodes.get(neighbor);
      if (nNode) nNode.neighbors.delete(nodeId);
      this._edges.delete(this._edgeKey(nodeId, neighbor));
    }
    return this._nodes.delete(nodeId);
  }

  addEdge(from: NodeId, to: NodeId, weight = 1): void {
    const fromNode = this._nodes.get(from);
    const toNode = this._nodes.get(to);
    if (!fromNode || !toNode) return;
    fromNode.neighbors.add(to);
    toNode.neighbors.add(from);
    this._edges.set(this._edgeKey(from, to), { from, to, weight });
  }

  removeEdge(from: NodeId, to: NodeId): boolean {
    const key = this._edgeKey(from, to);
    if (!this._edges.has(key)) return false;
    this._edges.delete(key);
    this._nodes.get(from)?.neighbors.delete(to);
    this._nodes.get(to)?.neighbors.delete(from);
    return true;
  }

  neighbors(nodeId: NodeId): NodeId[] {
    const node = this._nodes.get(nodeId);
    return node ? [...node.neighbors] : [];
  }

  hasNode(nodeId: NodeId): boolean {
    return this._nodes.has(nodeId);
  }

  hasEdge(from: NodeId, to: NodeId): boolean {
    return this._edges.has(this._edgeKey(from, to));
  }

  get nodeCount(): number {
    return this._nodes.size;
  }

  get edgeCount(): number {
    return this._edges.size;
  }

  nodes(): NodeId[] {
    return [...this._nodes.keys()];
  }

  degree(nodeId: NodeId): number {
    return this._nodes.get(nodeId)?.neighbors.size ?? 0;
  }

  buildFullMesh(nodeIds: NodeId[]): void {
    for (const id of nodeIds) this.addNode(id);
    for (let i = 0; i < nodeIds.length; i++) {
      for (let j = i + 1; j < nodeIds.length; j++) {
        this.addEdge(nodeIds[i], nodeIds[j]);
      }
    }
  }

  buildRing(nodeIds: NodeId[]): void {
    for (const id of nodeIds) this.addNode(id);
    for (let i = 0; i < nodeIds.length; i++) {
      this.addEdge(nodeIds[i], nodeIds[(i + 1) % nodeIds.length]);
    }
  }

  buildStar(center: NodeId, leaves: NodeId[]): void {
    this.addNode(center);
    for (const leaf of leaves) {
      this.addNode(leaf);
      this.addEdge(center, leaf);
    }
  }

  shortestPath(from: NodeId, to: NodeId): NodeId[] | null {
    if (!this._nodes.has(from) || !this._nodes.has(to)) return null;
    if (from === to) return [from];

    const visited = new Set<NodeId>();
    const queue: Array<{ node: NodeId; path: NodeId[] }> = [{ node: from, path: [from] }];
    visited.add(from);

    while (queue.length > 0) {
      const { node, path } = queue.shift()!;
      for (const neighbor of this.neighbors(node)) {
        if (neighbor === to) return [...path, to];
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push({ node: neighbor, path: [...path, neighbor] });
        }
      }
    }

    return null;
  }

  isConnected(): boolean {
    if (this._nodes.size <= 1) return true;
    const start = this._nodes.keys().next().value!;
    const visited = new Set<NodeId>();
    const stack = [start];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (visited.has(node)) continue;
      visited.add(node);
      for (const neighbor of this.neighbors(node)) {
        stack.push(neighbor);
      }
    }
    return visited.size === this._nodes.size;
  }

  clear(): void {
    this._nodes.clear();
    this._edges.clear();
  }

  private _edgeKey(from: NodeId, to: NodeId): string {
    return from < to ? `${from}↔${to}` : `${to}↔${from}`;
  }
}