import {
  dependencyEdgeTypes,
  type ArchitectureGraph,
  type ArchitectureNode,
  type ArchitectureViolation,
} from '@archrift/core';
import type { ArchitectureNodeSelector, ArchitectureRulesConfig } from './types.js';

export function evaluateRules(
  graph: ArchitectureGraph,
  config: ArchitectureRulesConfig,
): readonly ArchitectureViolation[] {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const violations: ArchitectureViolation[] = [];
  for (const rule of config.rules) {
    const relationships = rule.relationships ? new Set(rule.relationships) : dependencyEdgeTypes;
    for (const edge of graph.edges) {
      if (!relationships.has(edge.type)) continue;
      const source = nodes.get(edge.source);
      const target = nodes.get(edge.target);
      if (!source || !target || !matches(source, rule.from) || !matches(target, rule.disallow)) {
        continue;
      }
      violations.push({
        id: `${rule.name}:${edge.id}`,
        rule: rule.name,
        severity: rule.severity,
        blocking: rule.blocking,
        source: source.id,
        target: target.id,
        edge: edge.id,
        path: [source.id, target.id],
        ...(edge.location ? { location: edge.location } : {}),
        message: `${source.name} must not depend on ${target.name}`,
      });
    }
  }
  return violations.sort((left, right) => left.id.localeCompare(right.id));
}

function matches(node: ArchitectureNode, selector: ArchitectureNodeSelector): boolean {
  return (
    (!selector.type || node.type === selector.type) &&
    (!selector.name || matchesPattern(node.name, selector.name)) &&
    (!selector.module || matchesPattern(architectureModule(node) ?? '', selector.module))
  );
}

function architectureModule(node: ArchitectureNode): string | undefined {
  return node.type === 'module' ? node.name : node.module;
}

function matchesPattern(value: string, pattern: string): boolean {
  if (!pattern.includes('*')) return value === pattern;
  const expression = pattern
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${expression}$`).test(value);
}
