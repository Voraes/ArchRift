import { fileURLToPath } from 'node:url';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { analyzeNestJsArchitecture, NestJsAnalyzer } from './index.js';

const fixtureRoot = fileURLToPath(new URL('./__fixtures__/semantic', import.meta.url));
const demoRoot = fileURLToPath(new URL('../../../examples/demo-nestjs', import.meta.url));

describe('NestJsAnalyzer', () => {
  it('produces the exact semantic relationships for a fixture', async () => {
    const graph = await new NestJsAnalyzer().analyze({ root: fixtureRoot });
    const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
    const relationships = graph.edges.map(
      (edge) =>
        `${edge.type}:${names.get(edge.source) ?? '<unknown>'}->${names.get(edge.target) ?? '<unknown>'}`,
    );

    expect(relationships).toEqual([
      'consumes:app.completed->ListenerService',
      'contains:AppModule->AppController',
      'contains:AppModule->DataRepository',
      'contains:AppModule->AppService',
      'contains:AppModule->ListenerService',
      'contains:SharedModule->SharedService',
      'exports:AppModule->AppService',
      'exports:SharedModule->SharedService',
      'imports:AppModule->SharedModule',
      'injects:AppController->AppService',
      'injects:AppService->DataRepository',
      'injects:AppService->SharedService',
      'publishes:AppService->app.completed',
    ]);
    expect(graph.endpoints.map(({ method, path, handler }) => ({ method, path, handler }))).toEqual(
      [{ method: 'GET', path: '/items/:id', handler: 'find' }],
    );
    expect(graph.diagnostics).toEqual([]);
  });

  it('analyzes the complete demo and remains deterministic', async () => {
    const analyzer = new NestJsAnalyzer();
    const first = await analyzer.analyze({ root: demoRoot });
    const second = await analyzer.analyze({ root: demoRoot });
    const nodeByName = new Map(first.nodes.map((node) => [node.name, node.id]));

    expect(second).toEqual(first);
    expect(first.nodes).toHaveLength(21);
    expect(first.endpoints).toHaveLength(5);
    expect(first.diagnostics).toEqual([]);
    expect(first.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'injects',
          source: nodeByName.get('OrdersService'),
          target: nodeByName.get('PaymentsService'),
        }),
        expect.objectContaining({
          type: 'publishes',
          source: nodeByName.get('OrdersService'),
          target: nodeByName.get('order.created'),
        }),
        expect.objectContaining({
          type: 'consumes',
          source: nodeByName.get('order.created'),
          target: nodeByName.get('NotificationsService'),
        }),
      ]),
    );
  });

  it('reports invalid and unsupported project paths clearly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-unsupported-'));
    try {
      await writeFile(join(root, 'app.ts'), 'export class PlainTypeScript {}\n', 'utf8');
      await expect(analyzeNestJsArchitecture(root)).rejects.toThrow(
        'No NestJS @Module declarations were found',
      );
      await expect(analyzeNestJsArchitecture(join(root, 'missing'))).rejects.toThrow(
        'Project directory does not exist',
      );
      await expect(analyzeNestJsArchitecture(join(root, 'app.ts'))).rejects.toThrow(
        'Project path is not a directory',
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
