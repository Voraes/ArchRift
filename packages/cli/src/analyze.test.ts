import { describe, expect, it } from 'vitest';
import type { ArchitectureGraph } from '@archrift/core';
import { formatSummary } from './analyze.js';

describe('formatSummary', () => {
  it('reports graph counts without embellishing analysis confidence', () => {
    const graph: ArchitectureGraph = {
      schemaVersion: 1,
      project: { name: 'fixture', root: '.' },
      nodes: [
        { id: 'module:a#A', type: 'module', name: 'A', confidence: 'certain' },
        { id: 'service:b#B', type: 'service', name: 'B', confidence: 'certain' },
      ],
      edges: [
        {
          id: 'injects:module:a#A->service:b#B',
          type: 'injects',
          source: 'module:a#A',
          target: 'service:b#B',
          confidence: 'certain',
        },
      ],
      endpoints: [],
      diagnostics: [],
    };

    expect(formatSummary(graph)).toContain('Modules:       1');
    expect(formatSummary(graph)).toContain('Dependencies:  1');
  });
});
