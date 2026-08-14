import type { ArchitectureGraph, ArchitectureSnapshot, JsonValue } from './model.js';

export function createSnapshot(graph: ArchitectureGraph): ArchitectureSnapshot {
  return {
    schemaVersion: 1,
    project: { name: graph.project.name, root: '.' },
    nodes: graph.nodes
      .map((node) => ({
        ...node,
        ...(node.metadata ? { metadata: sortJsonObject(node.metadata) } : {}),
      }))
      .sort(compareIds),
    edges: graph.edges
      .map((edge) => ({
        ...edge,
        ...(edge.metadata ? { metadata: sortJsonObject(edge.metadata) } : {}),
      }))
      .sort(compareIds),
    endpoints: [...graph.endpoints].sort((left, right) => left.id.localeCompare(right.id)),
    diagnostics: [],
  };
}

function compareIds(left: { readonly id: string }, right: { readonly id: string }): number {
  return left.id.localeCompare(right.id);
}

function sortJsonObject(
  value: Readonly<Record<string, JsonValue>>,
): Readonly<Record<string, JsonValue>> {
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, sortJson(child)]),
  );
}

function sortJson(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === 'object') return sortJsonObject(value);
  return value;
}
