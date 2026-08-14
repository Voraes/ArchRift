import type {
  ArchitectureDiff,
  ArchitectureEdge,
  ArchitectureNode,
  ArchitectureSnapshot,
  HttpEndpoint,
} from './model.js';

export function diffArchitecture(
  baseline: ArchitectureSnapshot,
  current: ArchitectureSnapshot,
): ArchitectureDiff {
  const baselineEvents = baseline.nodes.filter(isEvent);
  const currentEvents = current.nodes.filter(isEvent);
  const nodes = compareById(baseline.nodes.filter(isNotEvent), current.nodes.filter(isNotEvent));
  const edges = compareById(baseline.edges, current.edges);
  const endpoints = compareById(baseline.endpoints, current.endpoints);
  const events = compareById(baselineEvents, currentEvents);

  return {
    schemaVersion: 1,
    nodes,
    edges,
    endpoints,
    events,
    summary: {
      addedNodes: nodes.added.length,
      removedNodes: nodes.removed.length,
      addedEdges: edges.added.length,
      removedEdges: edges.removed.length,
      addedEndpoints: endpoints.added.length,
      removedEndpoints: endpoints.removed.length,
      addedEvents: events.added.length,
      removedEvents: events.removed.length,
    },
  };
}

export function changedNodeIds(diff: ArchitectureDiff): readonly string[] {
  const ids = new Set<string>();
  for (const node of [
    ...diff.nodes.added,
    ...diff.nodes.removed,
    ...diff.events.added,
    ...diff.events.removed,
  ]) {
    ids.add(node.id);
  }
  for (const edge of [...diff.edges.added, ...diff.edges.removed]) {
    ids.add(edge.source);
    ids.add(edge.target);
  }
  for (const endpoint of [...diff.endpoints.added, ...diff.endpoints.removed]) {
    ids.add(endpoint.controller);
  }
  return [...ids].sort();
}

interface Identified {
  readonly id: string;
}

function compareById<T extends Identified>(
  baseline: readonly T[],
  current: readonly T[],
): { readonly added: readonly T[]; readonly removed: readonly T[] } {
  const baselineIds = new Set(baseline.map((item) => item.id));
  const currentIds = new Set(current.map((item) => item.id));
  return {
    added: current.filter((item) => !baselineIds.has(item.id)).sort(compareIds),
    removed: baseline.filter((item) => !currentIds.has(item.id)).sort(compareIds),
  };
}

function compareIds<T extends Identified>(left: T, right: T): number {
  return left.id.localeCompare(right.id);
}

function isEvent(node: ArchitectureNode): boolean {
  return node.type === 'event';
}

function isNotEvent(node: ArchitectureNode): boolean {
  return !isEvent(node);
}

export type DiffableArchitectureItem = ArchitectureNode | ArchitectureEdge | HttpEndpoint;
