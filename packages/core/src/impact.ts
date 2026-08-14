import { ArchitectureGraphIndex } from './graph-index.js';
import type { ArchitectureGraph, ArchitectureNode, ImpactAnalysis } from './model.js';

export function analyzeImpact(graph: ArchitectureGraph, subject: string): ImpactAnalysis {
  return analyzeImpactFromIndex(new ArchitectureGraphIndex(graph), subject);
}

export function analyzeImpactFromIndex(
  index: ArchitectureGraphIndex,
  subject: string,
): ImpactAnalysis {
  if (!index.node(subject)) throw new Error(`Cannot analyze impact for unknown node: ${subject}`);
  const direct = index.directDependents(subject);
  const directIds = new Set(direct.map((node) => node.id));
  const allDependents = index.transitiveDependents(subject);
  const transitive = allDependents.filter((node) => !directIds.has(node.id));
  const modules = new Set<string>();
  for (const node of allDependents) {
    const module = architectureModule(node);
    if (module) modules.add(module);
  }
  return {
    subject,
    directDependents: direct.map((node) => node.id).sort(),
    transitiveDependents: transitive.map((node) => node.id).sort(),
    affectedModules: [...modules].sort(),
    totalAffected: allDependents.length,
  };
}

function architectureModule(node: ArchitectureNode): string | undefined {
  return node.type === 'module' ? node.name : node.module;
}
