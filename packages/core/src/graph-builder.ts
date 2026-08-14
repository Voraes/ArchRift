import type {
  AnalysisDiagnostic,
  ArchitectureEdge,
  ArchitectureGraph,
  ArchitectureNode,
  HttpEndpoint,
} from './model.js';

const compareById = <T extends { readonly id: string }>(left: T, right: T): number =>
  left.id.localeCompare(right.id);

export class ArchitectureGraphBuilder {
  readonly #nodes = new Map<string, ArchitectureNode>();
  readonly #edges = new Map<string, ArchitectureEdge>();
  readonly #endpoints = new Map<string, HttpEndpoint>();
  readonly #diagnostics: AnalysisDiagnostic[] = [];

  addNode(node: ArchitectureNode): void {
    const existing = this.#nodes.get(node.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(node)) {
      throw new Error(`Architecture node id collision: ${node.id}`);
    }
    this.#nodes.set(node.id, node);
  }

  addEdge(edge: Omit<ArchitectureEdge, 'id'>): void {
    const id = edgeId(edge.type, edge.source, edge.target);
    const candidate = { ...edge, id };
    const existing = this.#edges.get(id);
    // A relationship may appear at multiple call sites. The first location is stable because
    // analyzers traverse normalized source order, while the architecture edge remains unique.
    if (existing) return;
    this.#edges.set(id, candidate);
  }

  addEndpoint(endpoint: HttpEndpoint): void {
    this.#endpoints.set(endpoint.id, endpoint);
  }

  addDiagnostic(diagnostic: AnalysisDiagnostic): void {
    this.#diagnostics.push(diagnostic);
  }

  build(project: ArchitectureGraph['project']): ArchitectureGraph {
    for (const edge of this.#edges.values()) {
      if (!this.#nodes.has(edge.source) || !this.#nodes.has(edge.target)) {
        throw new Error(`Edge ${edge.id} references an unknown node`);
      }
    }

    return {
      schemaVersion: 1,
      project,
      nodes: [...this.#nodes.values()].sort(compareById),
      edges: [...this.#edges.values()].sort(compareById),
      endpoints: [...this.#endpoints.values()].sort(compareById),
      diagnostics: [...this.#diagnostics].sort((left, right) =>
        `${left.code}:${left.source?.file ?? ''}:${left.source?.line ?? 0}`.localeCompare(
          `${right.code}:${right.source?.file ?? ''}:${right.source?.line ?? 0}`,
        ),
      ),
    };
  }
}

export function nodeId(type: ArchitectureNode['type'], file: string, name: string): string {
  return `${type}:${file}#${name}`;
}

export function edgeId(type: ArchitectureEdge['type'], source: string, target: string): string {
  return `${type}:${source}->${target}`;
}

export function serializeGraph(graph: ArchitectureGraph): string {
  return `${JSON.stringify(graph, null, 2)}\n`;
}
