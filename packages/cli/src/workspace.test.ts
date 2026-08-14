import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadRulesConfig } from '@archrift/rules';
import { analyzeArchitecture } from './analyze.js';
import { createWorkspaceData } from './workspace.js';

const fixtureRoot = fileURLToPath(new URL('./__fixtures__/violating-nestjs', import.meta.url));
const baselineRoot = fileURLToPath(new URL('./__fixtures__/baseline-nestjs', import.meta.url));

describe('createWorkspaceData', () => {
  it('integrates semantic analysis with configured architecture rules', async () => {
    const [graph, baseline, rules] = await Promise.all([
      analyzeArchitecture(fixtureRoot),
      analyzeArchitecture(baselineRoot),
      loadRulesConfig(`${fixtureRoot}/archrift.config.yml`),
    ]);
    const workspace = createWorkspaceData(graph, { baseline, rules });
    const names = new Map(graph.nodes.map((node) => [node.id, node.name]));

    expect(workspace.rulesEvaluated).toBe(true);
    expect(workspace.violations).toHaveLength(1);
    expect(names.get(workspace.violations[0]?.source ?? '')).toBe('OrdersController');
    expect(names.get(workspace.violations[0]?.target ?? '')).toBe('OrderRepository');
    expect(workspace.diff?.nodes.removed.map((node) => node.name)).toEqual(['OrdersService']);
    expect(workspace.impacts.length).toBeGreaterThan(0);
  });
});
