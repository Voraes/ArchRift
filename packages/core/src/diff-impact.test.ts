import { describe, expect, it } from 'vitest';
import {
  analyzeImpact,
  changedNodeIds,
  createSnapshot,
  diffArchitecture,
  edgeId,
  type ArchitectureGraph,
} from './index.js';

function graph(
  edges: readonly (readonly [string, string])[],
  includeEvent = false,
): ArchitectureGraph {
  const names = new Set(edges.flat());
  return {
    schemaVersion: 1,
    project: { name: 'fixture', root: '/unstable/path' },
    nodes: [
      ...[...names].map((name) => ({
        id: name,
        name,
        type: 'service' as const,
        module: `${name}Module`,
        confidence: 'certain' as const,
      })),
      ...(includeEvent
        ? [
            {
              id: 'event',
              name: 'order.created',
              type: 'event' as const,
              confidence: 'certain' as const,
            },
          ]
        : []),
    ].sort((left, right) => left.id.localeCompare(right.id)),
    edges: edges.map(([source, target]) => ({
      id: edgeId('injects', source, target),
      source,
      target,
      type: 'injects' as const,
      confidence: 'certain' as const,
    })),
    endpoints: [],
    diagnostics: [],
  };
}

describe('architecture snapshots and diffs', () => {
  it('normalizes unstable project roots without timestamps', () => {
    const snapshot = createSnapshot(graph([['A', 'B']]));
    expect(snapshot.project.root).toBe('.');
    expect(JSON.stringify(snapshot)).not.toContain('createdAt');
  });

  it('detects exact node, edge, and event additions and removals', () => {
    const baseline = createSnapshot(graph([['A', 'B']]));
    const current = createSnapshot(graph([['A', 'C']], true));
    const diff = diffArchitecture(baseline, current);

    expect(diff.nodes.added.map((node) => node.id)).toEqual(['C']);
    expect(diff.nodes.removed.map((node) => node.id)).toEqual(['B']);
    expect(diff.edges.added.map((edge) => edge.id)).toEqual([edgeId('injects', 'A', 'C')]);
    expect(diff.edges.removed.map((edge) => edge.id)).toEqual([edgeId('injects', 'A', 'B')]);
    expect(diff.events.added.map((event) => event.id)).toEqual(['event']);
    expect(changedNodeIds(diff)).toEqual(['A', 'B', 'C', 'event']);
  });
});

describe('analyzeImpact', () => {
  it('separates direct and transitive architectural dependents', () => {
    const current = graph([
      ['Checkout', 'Orders'],
      ['Orders', 'Payments'],
      ['Refunds', 'Payments'],
      ['Payments', 'Stripe'],
    ]);

    expect(analyzeImpact(current, 'Payments')).toEqual({
      subject: 'Payments',
      directDependents: ['Orders', 'Refunds'],
      transitiveDependents: ['Checkout'],
      affectedModules: ['CheckoutModule', 'OrdersModule', 'RefundsModule'],
      totalAffected: 3,
    });
  });

  it('handles a medium-sized dependency chain without recursive traversal', () => {
    const componentCount = 2_000;
    const current = graph(
      Array.from({ length: componentCount - 1 }, (_, index) => [
        `Component${String(index)}`,
        `Component${String(index + 1)}`,
      ]),
    );

    const impact = analyzeImpact(current, `Component${String(componentCount - 1)}`);

    expect(impact.directDependents).toEqual([`Component${String(componentCount - 2)}`]);
    expect(impact.transitiveDependents).toHaveLength(componentCount - 2);
    expect(impact.totalAffected).toBe(componentCount - 1);
  });
});
