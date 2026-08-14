import { describe, expect, it } from 'vitest';
import { ArchitectureGraphIndex, edgeId, type ArchitectureGraph } from './index.js';

const graph: ArchitectureGraph = {
  schemaVersion: 1,
  project: { name: 'graph-fixture', root: '.' },
  nodes: ['A', 'B', 'C', 'D', 'E'].map((name) => ({
    id: name,
    name,
    type: 'service',
    module: name === 'E' ? 'ExternalModule' : 'CoreModule',
    confidence: 'certain',
  })),
  edges: [
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'D'],
    ['D', 'B'],
    ['A', 'E'],
  ].map(([source, target]) => ({
    id: edgeId('injects', source!, target!),
    type: 'injects',
    source: source!,
    target: target!,
    confidence: 'certain',
  })),
  endpoints: [],
  diagnostics: [],
};

describe('ArchitectureGraphIndex', () => {
  const index = new ArchitectureGraphIndex(graph);

  it('finds direct, transitive, and reverse dependencies', () => {
    expect(index.directDependencies('A').map((node) => node.id)).toEqual(['B', 'E']);
    expect(index.transitiveDependencies('A').map((node) => node.id)).toEqual(['B', 'C', 'D', 'E']);
    expect(index.transitiveDependents('C').map((node) => node.id)).toEqual(['A', 'B', 'D']);
  });

  it('uses strongly connected components to report cycles', () => {
    expect(index.cycles()).toEqual([['B', 'C', 'D']]);
    expect(index.metrics('B').inCycle).toBe(true);
  });

  it('calculates explainable dependency metrics', () => {
    expect(index.metrics('A')).toMatchObject({
      incomingDependencies: 0,
      outgoingDependencies: 2,
      transitiveDependencies: 4,
      transitiveDependents: 0,
      moduleCoupling: 1,
      inCycle: false,
      graphDepth: 1,
    });
  });
});
