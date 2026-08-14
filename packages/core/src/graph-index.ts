import type {
  ArchitectureEdge,
  ArchitectureEdgeType,
  ArchitectureGraph,
  ArchitectureNode,
} from './model.js';

export const dependencyEdgeTypes: ReadonlySet<ArchitectureEdgeType> = new Set([
  'depends-on',
  'calls',
  'publishes',
  'consumes',
  'imports',
  'injects',
]);

export interface NodeMetrics {
  readonly incomingDependencies: number;
  readonly outgoingDependencies: number;
  readonly transitiveDependencies: number;
  readonly transitiveDependents: number;
  readonly graphDepth: number;
  readonly moduleCoupling: number;
  readonly inCycle: boolean;
}

export class ArchitectureGraphIndex {
  readonly #nodes: ReadonlyMap<string, ArchitectureNode>;
  readonly #outgoing: ReadonlyMap<string, readonly ArchitectureEdge[]>;
  readonly #incoming: ReadonlyMap<string, readonly ArchitectureEdge[]>;

  constructor(readonly graph: ArchitectureGraph) {
    this.#nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    this.#outgoing = indexEdges(graph.nodes, graph.edges, (edge) => edge.source);
    this.#incoming = indexEdges(graph.nodes, graph.edges, (edge) => edge.target);
  }

  node(id: string): ArchitectureNode | undefined {
    return this.#nodes.get(id);
  }

  outgoingEdges(
    id: string,
    types: ReadonlySet<ArchitectureEdgeType> = dependencyEdgeTypes,
  ): readonly ArchitectureEdge[] {
    return (this.#outgoing.get(id) ?? []).filter((edge) => types.has(edge.type));
  }

  incomingEdges(
    id: string,
    types: ReadonlySet<ArchitectureEdgeType> = dependencyEdgeTypes,
  ): readonly ArchitectureEdge[] {
    return (this.#incoming.get(id) ?? []).filter((edge) => types.has(edge.type));
  }

  directDependencies(id: string): readonly ArchitectureNode[] {
    return this.#edgeTargets(this.outgoingEdges(id), 'target');
  }

  directDependents(id: string): readonly ArchitectureNode[] {
    return this.#edgeTargets(this.incomingEdges(id), 'source');
  }

  transitiveDependencies(id: string): readonly ArchitectureNode[] {
    return this.#traverse(id, (current) => this.outgoingEdges(current), 'target');
  }

  transitiveDependents(id: string): readonly ArchitectureNode[] {
    return this.#traverse(id, (current) => this.incomingEdges(current), 'source');
  }

  cycles(): readonly (readonly string[])[] {
    const adjacency = this.#adjacency();
    const components = this.#components(adjacency);
    return components
      .filter(
        (component) =>
          component.length > 1 ||
          (component[0] !== undefined && adjacency.get(component[0])?.includes(component[0])),
      )
      .sort((left, right) => (left[0] ?? '').localeCompare(right[0] ?? ''));
  }

  metrics(id: string): NodeMetrics {
    const outgoing = this.outgoingEdges(id);
    const incoming = this.incomingEdges(id);
    const node = this.#nodes.get(id);
    const nodeModule = node ? architectureModule(node) : undefined;
    const coupledModules = new Set<string>();
    for (const edge of [...outgoing, ...incoming]) {
      const otherId = edge.source === id ? edge.target : edge.source;
      const otherNode = this.#nodes.get(otherId);
      const otherModule = otherNode ? architectureModule(otherNode) : undefined;
      if (otherModule && otherModule !== nodeModule) coupledModules.add(otherModule);
    }
    const cycles = this.cycles();
    return {
      incomingDependencies: incoming.length,
      outgoingDependencies: outgoing.length,
      transitiveDependencies: this.transitiveDependencies(id).length,
      transitiveDependents: this.transitiveDependents(id).length,
      graphDepth: this.#condensationDepth(id),
      moduleCoupling: coupledModules.size,
      inCycle: cycles.some((cycle) => cycle.includes(id)),
    };
  }

  #edgeTargets(
    edges: readonly ArchitectureEdge[],
    key: 'source' | 'target',
  ): readonly ArchitectureNode[] {
    const ids = [...new Set(edges.map((edge) => edge[key]))].sort();
    return ids.flatMap((id) => {
      const node = this.#nodes.get(id);
      return node ? [node] : [];
    });
  }

  #traverse(
    start: string,
    edgesFor: (id: string) => readonly ArchitectureEdge[],
    key: 'source' | 'target',
  ): readonly ArchitectureNode[] {
    const visited = new Set([start]);
    const queue = [start];
    let cursor = 0;
    while (cursor < queue.length) {
      const current = queue[cursor];
      cursor += 1;
      if (!current) break;
      for (const edge of edgesFor(current)) {
        const next = edge[key];
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
      }
    }
    visited.delete(start);
    return [...visited].sort().flatMap((id) => {
      const node = this.#nodes.get(id);
      return node ? [node] : [];
    });
  }

  #adjacency(): ReadonlyMap<string, readonly string[]> {
    return new Map(
      this.graph.nodes.map((node) => [
        node.id,
        this.outgoingEdges(node.id).map((edge) => edge.target),
      ]),
    );
  }

  #components(adjacency: ReadonlyMap<string, readonly string[]>): string[][] {
    return stronglyConnectedComponents(
      this.graph.nodes.map((node) => node.id),
      adjacency,
    );
  }

  #condensationDepth(id: string): number {
    const adjacency = this.#adjacency();
    const components = this.#components(adjacency);
    const componentByNode = new Map<string, number>();
    components.forEach((component, componentIndex) => {
      for (const nodeId of component) componentByNode.set(nodeId, componentIndex);
    });
    const componentEdges = new Map<number, Set<number>>(
      components.map((_, componentIndex) => [componentIndex, new Set()]),
    );
    for (const [source, targets] of adjacency) {
      const sourceComponent = componentByNode.get(source);
      if (sourceComponent === undefined) continue;
      for (const target of targets) {
        const targetComponent = componentByNode.get(target);
        if (targetComponent !== undefined && targetComponent !== sourceComponent) {
          componentEdges.get(sourceComponent)?.add(targetComponent);
        }
      }
    }
    const memo = new Map<number, number>();
    const depth = (component: number): number => {
      const cached = memo.get(component);
      if (cached !== undefined) return cached;
      const dependencies = [...(componentEdges.get(component) ?? [])];
      const value = dependencies.length === 0 ? 0 : 1 + Math.max(...dependencies.map(depth));
      memo.set(component, value);
      return value;
    };
    const component = componentByNode.get(id);
    return component === undefined ? 0 : depth(component);
  }
}

function indexEdges(
  nodes: readonly ArchitectureNode[],
  edges: readonly ArchitectureEdge[],
  key: (edge: ArchitectureEdge) => string,
): ReadonlyMap<string, readonly ArchitectureEdge[]> {
  const index = new Map<string, ArchitectureEdge[]>(nodes.map((node) => [node.id, []]));
  for (const edge of edges) index.get(key(edge))?.push(edge);
  for (const values of index.values())
    values.sort((left, right) => left.id.localeCompare(right.id));
  return index;
}

function stronglyConnectedComponents(
  nodeIds: readonly string[],
  adjacency: ReadonlyMap<string, readonly string[]>,
): string[][] {
  let currentIndex = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  const visit = (id: string): void => {
    indices.set(id, currentIndex);
    lowLinks.set(id, currentIndex);
    currentIndex += 1;
    stack.push(id);
    onStack.add(id);

    for (const neighbor of [...(adjacency.get(id) ?? [])].sort()) {
      if (!indices.has(neighbor)) {
        visit(neighbor);
        lowLinks.set(id, Math.min(lowLinks.get(id) ?? 0, lowLinks.get(neighbor) ?? 0));
      } else if (onStack.has(neighbor)) {
        lowLinks.set(id, Math.min(lowLinks.get(id) ?? 0, indices.get(neighbor) ?? 0));
      }
    }

    if (lowLinks.get(id) !== indices.get(id)) return;
    const component: string[] = [];
    let member: string | undefined;
    do {
      member = stack.pop();
      if (member) {
        onStack.delete(member);
        component.push(member);
      }
    } while (member !== id);
    components.push(component.sort());
  };

  for (const id of [...nodeIds].sort()) if (!indices.has(id)) visit(id);
  return components;
}

function architectureModule(node: ArchitectureNode): string | undefined {
  return node.type === 'module' ? node.name : node.module;
}
