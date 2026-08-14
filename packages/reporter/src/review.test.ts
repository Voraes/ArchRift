import type { ArchitectureGraph, ArchitectureNode } from '@archrift/core';
import type { ArchitectureRulesConfig } from '@archrift/rules';
import { describe, expect, it } from 'vitest';
import {
  architectureReportMarker,
  createArchitectureReview,
  formatArchitectureReview,
} from './index.js';

const rules: ArchitectureRulesConfig = {
  rules: [
    {
      name: 'controllers-must-not-access-repositories',
      from: { type: 'controller' },
      disallow: { type: 'repository' },
      severity: 'error',
      blocking: true,
    },
  ],
};

describe('architecture pull request review', () => {
  it('compares revisions, calculates blast radius, and identifies introduced violations', () => {
    const baseline = graph(
      [
        node('orders', 'module', 'OrdersModule'),
        node('controller', 'controller', 'OrdersController'),
      ],
      [],
    );
    const head = graph(
      [
        ...baseline.nodes,
        node('repository', 'repository', 'OrdersRepository'),
        node('checkout', 'service', 'CheckoutService', 'CheckoutModule'),
      ],
      [
        edge('controller-repository', 'controller', 'repository'),
        edge('checkout-controller', 'checkout', 'controller'),
      ],
    );

    const review = createArchitectureReview(baseline, head, rules);

    expect(review.diff.summary).toMatchObject({ addedNodes: 2, addedEdges: 2 });
    expect(review.affectedComponents).toEqual(['checkout', 'controller']);
    expect(review.affectedModules).toEqual(['CheckoutModule']);
    expect(review.introducedViolations).toHaveLength(1);
    expect(review.blocking).toBe(true);
    expect(review.impactLevel).toBe('HIGH');
  });

  it('uses the baseline graph for the blast radius of removed components', () => {
    const baseline = graph(
      [node('dependency', 'service', 'Dependency'), node('consumer', 'service', 'Consumer')],
      [edge('consumer-dependency', 'consumer', 'dependency')],
    );
    const review = createArchitectureReview(baseline, graph([baseline.nodes[1]!], []));

    expect(review.impacts).toContainEqual(
      expect.objectContaining({ subject: 'dependency', revision: 'base', totalAffected: 1 }),
    );
    expect(review.affectedComponents).toEqual(['consumer']);
  });

  it('does not treat an unchanged existing violation as introduced', () => {
    const unchanged = graph(
      [
        node('controller', 'controller', 'Controller'),
        node('repository', 'repository', 'Repository'),
      ],
      [edge('violation', 'controller', 'repository')],
    );

    const review = createArchitectureReview(unchanged, unchanged, rules);

    expect(review.currentViolations).toHaveLength(1);
    expect(review.introducedViolations).toHaveLength(0);
    expect(review.blocking).toBe(true);
  });

  it('formats one concise, stable Markdown report', () => {
    const baseline = graph([node('controller', 'controller', 'OrdersController')], []);
    const head = graph(
      [baseline.nodes[0]!, node('repository', 'repository', 'OrdersRepository')],
      [edge('new-dependency', 'controller', 'repository')],
    );
    const report = formatArchitectureReview(
      createArchitectureReview(baseline, head, rules),
      baseline,
      head,
    );

    expect(report).toContain(architectureReportMarker);
    expect(report).toContain('**Risk / Impact: HIGH**');
    expect(report).toContain('+1 dependency');
    expect(report).toContain('`OrdersController` → `OrdersRepository`');
    expect(report).toContain('controllers-must-not-access-repositories');
    expect(report).toContain('does not predict runtime failures');
  });

  it('formats plural change labels correctly', () => {
    const baseline = graph(
      [
        node('consumer', 'service', 'Consumer'),
        node('first', 'service', 'First'),
        node('second', 'service', 'Second'),
      ],
      [
        edge('first-dependency', 'consumer', 'first'),
        edge('second-dependency', 'consumer', 'second'),
      ],
    );
    const head = graph(baseline.nodes, []);

    expect(
      formatArchitectureReview(createArchitectureReview(baseline, head), baseline, head),
    ).toContain('-2 dependencies');
  });
});

function graph(
  nodes: readonly ArchitectureNode[],
  edges: ArchitectureGraph['edges'],
): ArchitectureGraph {
  return {
    schemaVersion: 1,
    project: { name: 'fixture', root: '.' },
    nodes,
    edges,
    endpoints: [],
    diagnostics: [],
  };
}

function node(
  id: string,
  type: ArchitectureNode['type'],
  name: string,
  module?: string,
): ArchitectureNode {
  return { id, type, name, ...(module ? { module } : {}), confidence: 'certain' };
}

function edge(id: string, source: string, target: string): ArchitectureGraph['edges'][number] {
  return { id, type: 'depends-on', source, target, confidence: 'certain' };
}
