import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { edgeId, type ArchitectureGraph } from '@archrift/core';
import { evaluateRules, loadRulesConfig, parseRulesConfig } from './index.js';

const graph: ArchitectureGraph = {
  schemaVersion: 1,
  project: { name: 'rules-fixture', root: '.' },
  nodes: [
    {
      id: 'controller',
      type: 'controller',
      name: 'OrdersController',
      module: 'OrdersModule',
      confidence: 'certain',
    },
    {
      id: 'repository',
      type: 'repository',
      name: 'OrderRepository',
      module: 'OrdersModule',
      confidence: 'certain',
    },
  ],
  edges: [
    {
      id: edgeId('injects', 'controller', 'repository'),
      type: 'injects',
      source: 'controller',
      target: 'repository',
      confidence: 'certain',
      location: { file: 'src/orders.controller.ts', line: 8, column: 5 },
    },
  ],
  endpoints: [],
  diagnostics: [],
};

describe('architecture rules', () => {
  it('parses and evaluates forbidden dependency boundaries', () => {
    const config = parseRulesConfig(`
rules:
  - name: controllers-must-not-access-repositories
    from:
      type: controller
    disallow:
      type: repository
`);

    expect(evaluateRules(graph, config)).toEqual([
      expect.objectContaining({
        rule: 'controllers-must-not-access-repositories',
        source: 'controller',
        target: 'repository',
        blocking: true,
        location: { file: 'src/orders.controller.ts', line: 8, column: 5 },
      }),
    ]);
  });

  it('supports module globs and relationship constraints', () => {
    const config = parseRulesConfig(`
rules:
  - name: domain-must-not-import-infrastructure
    from: { module: "*DomainModule" }
    disallow: { module: "*InfrastructureModule" }
    relationships: [imports]
    severity: warning
`);
    expect(config.rules[0]).toMatchObject({ severity: 'warning', blocking: false });
  });

  it('rejects malformed and duplicate rules with actionable paths', () => {
    expect(() => parseRulesConfig('rules: [{ name: bad, from: {}, disallow: {} }]')).toThrow(
      'rules[0].from',
    );
    expect(() =>
      parseRulesConfig(`
rules:
  - { name: duplicate, from: { type: service }, disallow: { type: repository } }
  - { name: duplicate, from: { type: controller }, disallow: { type: repository } }
`),
    ).toThrow('duplicate rule name');
    expect(() =>
      parseRulesConfig(
        'rules: [{ name: typo, form: { type: controller }, disallow: { type: repository } }]',
      ),
    ).toThrow('unknown field "form"');
  });

  it('reports a missing rules file clearly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-rules-'));
    try {
      await expect(loadRulesConfig(join(root, 'missing.yml'))).rejects.toThrow(
        'Architecture rules file was not found',
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
