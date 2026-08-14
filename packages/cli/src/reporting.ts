import type {
  ArchitectureDiff,
  ArchitectureGraph,
  ArchitectureViolation,
  ImpactAnalysis,
} from '@archrift/core';

export function formatDiff(
  diff: ArchitectureDiff,
  baseline: ArchitectureGraph,
  current: ArchitectureGraph,
): string {
  const names = new Map(
    [...baseline.nodes, ...current.nodes].map((node) => [node.id, node.name] as const),
  );
  const added = [
    ...diff.nodes.added.map((node) => `${node.type}: ${node.name}`),
    ...diff.events.added.map((node) => `event: ${node.name}`),
    ...diff.edges.added.map(
      (edge) =>
        `${names.get(edge.source) ?? edge.source} → ${names.get(edge.target) ?? edge.target} [${edge.type}]`,
    ),
    ...diff.endpoints.added.map((endpoint) => `${endpoint.method} ${endpoint.path}`),
  ];
  const removed = [
    ...diff.nodes.removed.map((node) => `${node.type}: ${node.name}`),
    ...diff.events.removed.map((node) => `event: ${node.name}`),
    ...diff.edges.removed.map(
      (edge) =>
        `${names.get(edge.source) ?? edge.source} → ${names.get(edge.target) ?? edge.target} [${edge.type}]`,
    ),
    ...diff.endpoints.removed.map((endpoint) => `${endpoint.method} ${endpoint.path}`),
  ];
  return [
    'Architecture Diff',
    '',
    'ADDED',
    ...(added.length > 0 ? added.map((line) => `+ ${line}`) : ['  None']),
    '',
    'REMOVED',
    ...(removed.length > 0 ? removed.map((line) => `- ${line}`) : ['  None']),
  ].join('\n');
}

export function formatImpact(impact: ImpactAnalysis, graph: ArchitectureGraph): string {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node.name]));
  const subject = nodes.get(impact.subject) ?? impact.subject;
  const list = (ids: readonly string[]): string[] =>
    ids.length > 0 ? ids.map((id) => `  ${nodes.get(id) ?? id}`) : ['  None'];
  return [
    `Dependency Blast Radius: ${subject}`,
    '',
    `Direct dependents (${String(impact.directDependents.length)})`,
    ...list(impact.directDependents),
    '',
    `Transitive dependents (${String(impact.transitiveDependents.length)})`,
    ...list(impact.transitiveDependents),
    '',
    'Potentially affected modules',
    ...(impact.affectedModules.length > 0
      ? impact.affectedModules.map((module) => `  ${module}`)
      : ['  None']),
  ].join('\n');
}

export function formatViolations(
  violations: readonly ArchitectureViolation[],
  graph: ArchitectureGraph,
): string {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node.name]));
  if (violations.length === 0) return 'Architecture rules passed\n\nNo violations found.';
  return [
    `Architecture violations: ${String(violations.length)}`,
    '',
    ...violations.flatMap((violation) => [
      `${violation.severity.toUpperCase()} ${violation.rule}`,
      `  ${nodes.get(violation.source) ?? violation.source} → ${nodes.get(violation.target) ?? violation.target}`,
      ...(violation.location
        ? [`  ${violation.location.file}:${String(violation.location.line)}`]
        : []),
      '',
    ]),
  ]
    .join('\n')
    .trimEnd();
}
