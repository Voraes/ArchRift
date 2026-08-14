import type { ArchitectureEdge, ArchitectureGraph } from '@archrift/core';
import { addedDependencies, removedDependencies, type ArchitectureReview } from './review.js';

export const architectureReportMarker = '<!-- archrift-architecture-review -->';
const detailLimit = 12;
const valueLengthLimit = 200;

export function formatArchitectureReview(
  review: ArchitectureReview,
  baseline: ArchitectureGraph,
  head: ArchitectureGraph,
): string {
  const added = addedDependencies(review);
  const removed = removedDependencies(review);
  const modulesAdded = review.diff.nodes.added.filter((node) => node.type === 'module').length;
  const modulesRemoved = review.diff.nodes.removed.filter((node) => node.type === 'module').length;
  const componentsAdded = review.diff.nodes.added.length - modulesAdded;
  const componentsRemoved = review.diff.nodes.removed.length - modulesRemoved;
  const lines = [
    architectureReportMarker,
    '## Architecture Review',
    '',
    `**Risk / Impact: ${review.impactLevel}**`,
    '',
    '| Changes | Affected components | Violations | New cycles |',
    '| --- | ---: | ---: | ---: |',
    `| ${formatChanges([
      [added.length, 'dependency'],
      [-removed.length, 'dependency'],
      [modulesAdded, 'module'],
      [-modulesRemoved, 'module'],
      [componentsAdded, 'component'],
      [-componentsRemoved, 'component'],
      [review.diff.summary.addedEndpoints, 'endpoint'],
      [-review.diff.summary.removedEndpoints, 'endpoint'],
      [review.diff.summary.addedEvents, 'event'],
      [-review.diff.summary.removedEvents, 'event'],
    ])} | ${String(review.affectedComponents.length)} | ${String(review.currentViolations.length)} (${String(review.introducedViolations.length)} new) | ${String(review.newCycles.length)} |`,
  ];

  appendEdges(lines, 'New dependencies', added, head);
  appendEdges(lines, 'Removed dependencies', removed, baseline);
  appendList(lines, 'Potential blast radius', review.affectedModules);
  appendViolations(lines, review, head);
  appendCycles(lines, review);

  lines.push(
    '',
    '_Potential impact is derived from static dependency relationships and does not predict runtime failures._',
  );
  return lines.join('\n');
}

function appendEdges(
  lines: string[],
  heading: string,
  edges: readonly ArchitectureEdge[],
  graph: ArchitectureGraph,
): void {
  if (edges.length === 0) return;
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
  lines.push('', `### ${heading}`, '');
  for (const edge of edges.slice(0, detailLimit)) {
    lines.push(
      `- ${code(names.get(edge.source) ?? edge.source)} → ${code(names.get(edge.target) ?? edge.target)} (${edge.type})`,
    );
  }
  appendOmitted(lines, edges.length);
}

function appendList(lines: string[], heading: string, values: readonly string[]): void {
  if (values.length === 0) return;
  lines.push('', `### ${heading}`, '', values.slice(0, detailLimit).map(code).join(', '));
  appendOmitted(lines, values.length);
}

function appendViolations(
  lines: string[],
  review: ArchitectureReview,
  graph: ArchitectureGraph,
): void {
  if (review.currentViolations.length === 0) return;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node.name]));
  lines.push('', '### Architecture violations', '');
  for (const violation of review.currentViolations.slice(0, detailLimit)) {
    const introduced = review.introducedViolations.some((item) => item.id === violation.id);
    const status = violation.blocking ? 'blocking' : violation.severity;
    lines.push(
      `- ${code(violation.rule)} (${status}${introduced ? ', new' : ''}): ${code(nodes.get(violation.source) ?? violation.source)} → ${code(nodes.get(violation.target) ?? violation.target)}${sourceSuffix(violation.location)}`,
    );
  }
  appendOmitted(lines, review.currentViolations.length);
}

function appendCycles(lines: string[], review: ArchitectureReview): void {
  if (review.newCycles.length === 0) return;
  lines.push('', '### New dependency cycles', '');
  for (const cycle of review.newCycles.slice(0, detailLimit)) {
    lines.push(`- ${cycle.map(code).join(' → ')}`);
  }
  appendOmitted(lines, review.newCycles.length);
}

function sourceSuffix(
  location: { readonly file: string; readonly line: number } | undefined,
): string {
  return location ? ` — ${code(`${location.file}:${String(location.line)}`)}` : '';
}

function formatChanges(values: readonly (readonly [number, string])[]): string {
  const changes = values
    .filter(([count]) => count !== 0)
    .map(([count, name]) => `${count > 0 ? '+' : ''}${String(count)} ${plural(name, count)}`);
  return changes.length > 0 ? changes.join(', ') : 'No architecture changes';
}

function plural(name: string, count: number): string {
  if (Math.abs(count) === 1) return name;
  return name.endsWith('y') ? `${name.slice(0, -1)}ies` : `${name}s`;
}

function code(value: string): string {
  const bounded =
    value.length > valueLengthLimit ? `${value.slice(0, valueLengthLimit - 1)}…` : value;
  return `\`${bounded.replaceAll('`', 'ˋ').replaceAll('\n', ' ')}\``;
}

function appendOmitted(lines: string[], count: number): void {
  if (count > detailLimit) lines.push(`- …and ${String(count - detailLimit)} more`);
}
