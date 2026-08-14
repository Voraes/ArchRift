import {
  ArchitectureGraphIndex,
  analyzeImpactFromIndex,
  changedNodeIds,
  createSnapshot,
  diffArchitecture,
  type ArchitectureGraph,
  type ArchitectureSnapshot,
  type ArchitectureWorkspaceData,
} from '@archrift/core';
import { evaluateRules, type ArchitectureRulesConfig } from '@archrift/rules';

export function createWorkspaceData(
  graph: ArchitectureGraph,
  options: {
    readonly baseline?: ArchitectureSnapshot;
    readonly rules?: ArchitectureRulesConfig;
  } = {},
): ArchitectureWorkspaceData {
  const snapshot = createSnapshot(graph);
  const diff = options.baseline ? diffArchitecture(options.baseline, snapshot) : undefined;
  const nodeIds = new Set(graph.nodes.map((node) => node.id));
  const graphIndex = new ArchitectureGraphIndex(graph);
  const impacts = diff
    ? changedNodeIds(diff)
        .filter((id) => nodeIds.has(id))
        .map((id) => analyzeImpactFromIndex(graphIndex, id))
    : [];
  return {
    graph,
    ...(options.baseline ? { baseline: options.baseline } : {}),
    ...(diff ? { diff } : {}),
    rulesEvaluated: Boolean(options.rules),
    violations: options.rules ? evaluateRules(graph, options.rules) : [],
    impacts,
  };
}
