import {
  ArchitectureGraphIndex,
  analyzeImpactFromIndex,
  changedNodeIds,
  createSnapshot,
  dependencyEdgeTypes,
  diffArchitecture,
  type ArchitectureDiff,
  type ArchitectureGraph,
  type ArchitectureViolation,
  type ImpactAnalysis,
} from '@archrift/core';
import { evaluateRules, type ArchitectureRulesConfig } from '@archrift/rules';

export type ArchitectureImpactLevel = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH';

export interface RevisionImpact extends ImpactAnalysis {
  readonly revision: 'base' | 'head';
}

export interface ArchitectureReview {
  readonly diff: ArchitectureDiff;
  readonly impactLevel: ArchitectureImpactLevel;
  readonly impacts: readonly RevisionImpact[];
  readonly affectedComponents: readonly string[];
  readonly affectedModules: readonly string[];
  readonly currentViolations: readonly ArchitectureViolation[];
  readonly introducedViolations: readonly ArchitectureViolation[];
  readonly newCycles: readonly (readonly string[])[];
  readonly blocking: boolean;
}

export function createArchitectureReview(
  baselineGraph: ArchitectureGraph,
  headGraph: ArchitectureGraph,
  rules?: ArchitectureRulesConfig,
): ArchitectureReview {
  const baseline = createSnapshot(baselineGraph);
  const head = createSnapshot(headGraph);
  const diff = diffArchitecture(baseline, head);
  const baselineIds = new Set(baseline.nodes.map((node) => node.id));
  const headIds = new Set(head.nodes.map((node) => node.id));
  const baselineIndex = new ArchitectureGraphIndex(baseline);
  const headIndex = new ArchitectureGraphIndex(head);
  const impacts: RevisionImpact[] = [];

  for (const id of changedNodeIds(diff)) {
    if (headIds.has(id)) {
      impacts.push({ ...analyzeImpactFromIndex(headIndex, id), revision: 'head' });
    } else if (baselineIds.has(id))
      impacts.push({ ...analyzeImpactFromIndex(baselineIndex, id), revision: 'base' });
  }

  const affectedComponents = [
    ...new Set(
      impacts.flatMap((impact) => [...impact.directDependents, ...impact.transitiveDependents]),
    ),
  ].sort();
  const affectedModules = [...new Set(impacts.flatMap((impact) => impact.affectedModules))].sort();
  const baselineViolations = rules ? evaluateRules(baseline, rules) : [];
  const currentViolations = rules ? evaluateRules(head, rules) : [];
  const baselineViolationIds = new Set(baselineViolations.map((violation) => violation.id));
  const introducedViolations = currentViolations.filter(
    (violation) => !baselineViolationIds.has(violation.id),
  );
  const baselineCycles = new Set(baselineIndex.cycles().map(cycleKey));
  const newCycles = headIndex.cycles().filter((cycle) => !baselineCycles.has(cycleKey(cycle)));
  const blocking = currentViolations.some((violation) => violation.blocking);

  return {
    diff,
    impactLevel: classifyImpact({
      diff,
      affectedComponents: affectedComponents.length,
      violations: currentViolations.length,
      blocking,
      newCycles: newCycles.length,
    }),
    impacts,
    affectedComponents,
    affectedModules,
    currentViolations,
    introducedViolations,
    newCycles,
    blocking,
  };
}

export function addedDependencies(review: ArchitectureReview) {
  return review.diff.edges.added.filter((edge) => dependencyEdgeTypes.has(edge.type));
}

export function removedDependencies(review: ArchitectureReview) {
  return review.diff.edges.removed.filter((edge) => dependencyEdgeTypes.has(edge.type));
}

function classifyImpact(input: {
  readonly diff: ArchitectureDiff;
  readonly affectedComponents: number;
  readonly violations: number;
  readonly blocking: boolean;
  readonly newCycles: number;
}): ArchitectureImpactLevel {
  if (input.blocking || input.newCycles > 0) return 'HIGH';
  const summary = input.diff.summary;
  const changeCount =
    summary.addedNodes +
    summary.removedNodes +
    summary.addedEdges +
    summary.removedEdges +
    summary.addedEndpoints +
    summary.removedEndpoints +
    summary.addedEvents +
    summary.removedEvents;
  if (input.violations > 0 || input.affectedComponents >= 5 || changeCount >= 5) return 'MEDIUM';
  if (changeCount > 0) return 'LOW';
  return 'NONE';
}

function cycleKey(cycle: readonly string[]): string {
  return [...cycle].sort().join('\u0000');
}
