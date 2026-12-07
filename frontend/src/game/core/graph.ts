import type {
  GraphEdge,
  GraphEdgeType,
  GraphNode,
  GraphNodeType,
  KnowledgeGraphData,
} from './types';

export interface GraphPath {
  nodeIds: string[];
  edges: GraphEdge[];
}

export interface ContradictionLink {
  edge: GraphEdge;
  sourceNode: GraphNode;
  targetNode: GraphNode;
}

/**
 * Lightweight typed KnowledgeGraph wrapper supporting BFS shortest paths,
 * contradiction resolution queries, and evidence support traversals.
 */
export class KnowledgeGraph {
  private readonly nodesById = new Map<string, GraphNode>();
  private readonly nodesByRefId = new Map<string, GraphNode>();
  private readonly outEdges = new Map<string, GraphEdge[]>();
  private readonly inEdges = new Map<string, GraphEdge[]>();
  private readonly allEdges: GraphEdge[] = [];

  constructor(data: KnowledgeGraphData) {
    for (const node of data.nodes) {
      this.nodesById.set(node.id, node);
      this.nodesByRefId.set(node.refId, node);
      this.outEdges.set(node.id, []);
      this.inEdges.set(node.id, []);
    }

    for (const edge of data.edges) {
      if (!this.nodesById.has(edge.source) || !this.nodesById.has(edge.target)) {
        continue;
      }
      this.allEdges.push(edge);
      this.outEdges.get(edge.source)!.push(edge);
      this.inEdges.get(edge.target)!.push(edge);
    }
  }

  get nodeCount(): number {
    return this.nodesById.size;
  }

  get edgeCount(): number {
    return this.allEdges.length;
  }

  getNodes(): GraphNode[] {
    return Array.from(this.nodesById.values());
  }

  getEdges(): GraphEdge[] {
    return [...this.allEdges];
  }

  getNode(nodeId: string): GraphNode | undefined {
    return this.nodesById.get(nodeId);
  }

  getNodeByRef(refId: string): GraphNode | undefined {
    return this.nodesByRefId.get(refId);
  }

  getNodesByType(type: GraphNodeType): GraphNode[] {
    return this.getNodes().filter((node) => node.type === type);
  }

  getEdgesFrom(nodeId: string, edgeTypes?: readonly GraphEdgeType[]): GraphEdge[] {
    const edges = this.outEdges.get(nodeId) ?? [];
    if (!edgeTypes || edgeTypes.length === 0) return [...edges];
    const allowed = new Set(edgeTypes);
    return edges.filter((edge) => allowed.has(edge.type));
  }

  getEdgesTo(nodeId: string, edgeTypes?: readonly GraphEdgeType[]): GraphEdge[] {
    const edges = this.inEdges.get(nodeId) ?? [];
    if (!edgeTypes || edgeTypes.length === 0) return [...edges];
    const allowed = new Set(edgeTypes);
    return edges.filter((edge) => allowed.has(edge.type));
  }

  getNeighbors(
    nodeId: string,
    direction: 'outgoing' | 'incoming' | 'both' = 'both',
    edgeTypes?: readonly GraphEdgeType[],
  ): GraphNode[] {
    const neighborIds = new Set<string>();
    if (direction === 'outgoing' || direction === 'both') {
      for (const edge of this.getEdgesFrom(nodeId, edgeTypes)) {
        neighborIds.add(edge.target);
      }
    }
    if (direction === 'incoming' || direction === 'both') {
      for (const edge of this.getEdgesTo(nodeId, edgeTypes)) {
        neighborIds.add(edge.source);
      }
    }
    return Array.from(neighborIds)
      .map((id) => this.nodesById.get(id))
      .filter((node): node is GraphNode => node !== undefined);
  }

  /**
   * Finds shortest path using BFS across undirected (or directed) edges.
   */
  findShortestPath(
    startId: string,
    goalId: string,
    options?: {
      directed?: boolean;
      allowedEdgeTypes?: readonly GraphEdgeType[];
      includeHidden?: boolean;
    },
  ): GraphPath | null {
    const startNode = this.resolveNode(startId);
    const goalNode = this.resolveNode(goalId);
    if (!startNode || !goalNode) return null;

    if (startNode.id === goalNode.id) {
      return { nodeIds: [startNode.id], edges: [] };
    }

    const directed = options?.directed ?? false;
    const includeHidden = options?.includeHidden ?? true;
    const allowedTypes = options?.allowedEdgeTypes ? new Set(options.allowedEdgeTypes) : null;

    const visited = new Set<string>([startNode.id]);
    const parent = new Map<string, { prevNodeId: string; edge: GraphEdge }>();
    const queue: string[] = [startNode.id];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const outgoing = this.outEdges.get(current) ?? [];
      const incoming = directed ? [] : (this.inEdges.get(current) ?? []);

      const candidateEdges = [
        ...outgoing.map((edge) => ({ edge, nextId: edge.target })),
        ...incoming.map((edge) => ({ edge, nextId: edge.source })),
      ];

      for (const { edge, nextId } of candidateEdges) {
        if (!includeHidden && edge.isHidden) continue;
        if (allowedTypes && !allowedTypes.has(edge.type)) continue;
        if (visited.has(nextId)) continue;

        visited.add(nextId);
        parent.set(nextId, { prevNodeId: current, edge });

        if (nextId === goalNode.id) {
          return this.reconstructPath(startNode.id, goalNode.id, parent);
        }
        queue.push(nextId);
      }
    }

    return null;
  }

  /**
   * Returns all contradiction edges, optionally filtered to a specific node ID or refId.
   */
  findContradictions(nodeOrRefId?: string): ContradictionLink[] {
    const targetNode = nodeOrRefId ? this.resolveNode(nodeOrRefId) : undefined;
    if (nodeOrRefId && !targetNode) return [];

    return this.allEdges
      .filter((edge) => {
        if (edge.type !== 'CONTRADICTS') return false;
        if (!targetNode) return true;
        return edge.source === targetNode.id || edge.target === targetNode.id;
      })
      .map((edge) => ({
        edge,
        sourceNode: this.nodesById.get(edge.source)!,
        targetNode: this.nodesById.get(edge.target)!,
      }));
  }

  /**
   * Finds all Evidence nodes that SUPPORT or CONFIRM the given node/refId.
   */
  getSupportingEvidence(nodeOrRefId: string): GraphNode[] {
    const target = this.resolveNode(nodeOrRefId);
    if (!target) return [];
    const incoming = this.getEdgesTo(target.id, ['SUPPORTS', 'CONFIRMS']);
    return incoming
      .map((edge) => this.nodesById.get(edge.source))
      .filter((node): node is GraphNode => node !== undefined && node.type === 'Evidence');
  }

  /**
   * Checks whether two entities are connected within the graph.
   */
  isConnected(aId: string, bId: string): boolean {
    return this.findShortestPath(aId, bId) !== null;
  }

  /**
   * Extracts a subgraph filtered to the specified node IDs (e.g. player-discovered entities).
   */
  getSubgraph(visibleNodeIds: ReadonlySet<string>): KnowledgeGraphData {
    const nodes = this.getNodes().filter((node) => visibleNodeIds.has(node.id));
    const edges = this.allEdges.filter(
      (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target),
    );
    return { nodes, edges };
  }

  private resolveNode(nodeOrRefId: string): GraphNode | undefined {
    return this.nodesById.get(nodeOrRefId) ?? this.nodesByRefId.get(nodeOrRefId);
  }

  private reconstructPath(
    startId: string,
    goalId: string,
    parent: Map<string, { prevNodeId: string; edge: GraphEdge }>,
  ): GraphPath {
    const nodeIds: string[] = [goalId];
    const edges: GraphEdge[] = [];
    let cursor = goalId;

    while (cursor !== startId) {
      const step = parent.get(cursor);
      if (!step) break;
      edges.push(step.edge);
      nodeIds.push(step.prevNodeId);
      cursor = step.prevNodeId;
    }

    nodeIds.reverse();
    edges.reverse();
    return { nodeIds, edges };
  }
}
