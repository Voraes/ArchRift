import { describe, expect, it } from 'vitest';
import {
  analyzeImpact,
  createSnapshot,
  diffArchitecture,
  edgeId,
  type ArchitectureGraph,
  type ArchitectureViolation,
} from '@archrift/core';
import {
  applyImpact,
  applyViolations,
  buildDiffViewerModel,
  buildViewerModel,
} from './view-model.js';

const graph: ArchitectureGraph = {
  schemaVersion: 1,
  project: { name: 'viewer-fixture', root: '.' },
  nodes: [
    { id: 'orders', type: 'module', name: 'OrdersModule', confidence: 'certain' },
    { id: 'payments', type: 'module', name: 'PaymentsModule', confidence: 'certain' },
    {
      id: 'order-service',
      type: 'service',
      name: 'OrdersService',
      module: 'OrdersModule',
      confidence: 'certain',
    },
    {
      id: 'payment-service',
      type: 'service',
      name: 'PaymentsService',
      module: 'PaymentsModule',
      confidence: 'certain',
    },
  ],
  edges: [
    {
      id: edgeId('injects', 'order-service', 'payment-service'),
      type: 'injects',
      source: 'order-service',
      target: 'payment-service',
      confidence: 'certain',
    },
  ],
  endpoints: [],
  diagnostics: [],
};

describe('buildViewerModel', () => {
  it('aggregates component dependencies in module view', () => {
    const model = buildViewerModel(graph, 'modules', new Set(['service']), '');
    expect(model.nodes.map((node) => node.id).sort()).toEqual(['orders', 'payments']);
    expect(model.edges).toEqual([
      expect.objectContaining({ source: 'orders', target: 'payments' }),
    ]);
  });

  it('groups filtered components under their modules', () => {
    const model = buildViewerModel(graph, 'components', new Set(['service']), 'orders');
    expect(model.nodes.map((node) => node.id)).toEqual(['orders', 'order-service']);
    expect(model.nodes[1]?.parentId).toBe('orders');
  });

  it('marks added relationships and their affected components', () => {
    const baseline = { ...graph, edges: [] };
    const diff = diffArchitecture(createSnapshot(baseline), createSnapshot(graph));
    const model = buildDiffViewerModel(graph, baseline, diff);
    expect(model.edges[0]?.data?.change).toBe('added');
    expect(model.nodes.find((node) => node.id === 'order-service')?.data.change).toBe('affected');
  });

  it('applies direct impact and violation states without changing graph identity', () => {
    const model = buildViewerModel(graph, 'components', new Set(['service']), '');
    const impactModel = applyImpact(model, analyzeImpact(graph, 'payment-service'));
    expect(impactModel.nodes.find((node) => node.id === 'order-service')?.data.impact).toBe(
      'direct',
    );
    const violation: ArchitectureViolation = {
      id: 'rule:edge',
      rule: 'forbidden',
      severity: 'error',
      blocking: true,
      source: 'order-service',
      target: 'payment-service',
      edge: edgeId('injects', 'order-service', 'payment-service'),
      path: ['order-service', 'payment-service'],
      message: 'forbidden',
    };
    const violationModel = applyViolations(model, [violation]);
    expect(violationModel.edges[0]?.data?.violation).toBe(true);
  });
});
