import { describe, expect, it } from 'vitest';
import { ArchitectureGraphBuilder, nodeId, serializeGraph } from './index.js';

describe('ArchitectureGraphBuilder', () => {
  it('normalizes graph ordering and serialization', () => {
    const builder = new ArchitectureGraphBuilder();
    const second = nodeId('service', 'src/b.ts', 'B');
    const first = nodeId('service', 'src/a.ts', 'A');
    builder.addNode({ id: second, type: 'service', name: 'B', confidence: 'certain' });
    builder.addNode({ id: first, type: 'service', name: 'A', confidence: 'certain' });
    builder.addEdge({ type: 'injects', source: first, target: second, confidence: 'certain' });
    builder.addEdge({
      type: 'injects',
      source: first,
      target: second,
      confidence: 'certain',
      location: { file: 'src/a.ts', line: 20, column: 5 },
    });

    const graph = builder.build({ name: 'fixture', root: '.' });

    expect(graph.nodes.map((node) => node.name)).toEqual(['A', 'B']);
    expect(serializeGraph(graph)).toBe(`${JSON.stringify(graph, null, 2)}\n`);
  });

  it('rejects dangling graph edges', () => {
    const builder = new ArchitectureGraphBuilder();
    builder.addNode({ id: 'service:a#A', type: 'service', name: 'A', confidence: 'certain' });
    builder.addEdge({
      type: 'injects',
      source: 'service:a#A',
      target: 'service:b#B',
      confidence: 'certain',
    });

    expect(() => builder.build({ name: 'fixture', root: '.' })).toThrow('unknown node');
  });
});
