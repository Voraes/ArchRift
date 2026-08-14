import { resolve } from 'node:path';
import { stdout } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { analyzeArchitecture, writeSnapshot } from '../packages/cli/dist/index.js';
import { edgeId, nodeId } from '../packages/core/dist/index.js';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const projectRoot = resolve(repositoryRoot, 'examples/demo-nestjs');
const outputPath = resolve(projectRoot, '.architecture/snapshot.json');
const current = await analyzeArchitecture(projectRoot);
const nodesByName = new Map(current.nodes.map((node) => [node.name, node]));
const stripe = requiredNode(nodesByName, 'StripeAdapter');
const paymentsModule = requiredNode(nodesByName, 'PaymentsModule');
const paymentsService = requiredNode(nodesByName, 'PaymentsService');
const legacyId = nodeId(
  'service',
  'src/payments/legacy-billing.service.ts',
  'LegacyBillingService',
);
const baseline = {
  ...current,
  nodes: [
    ...current.nodes.filter((node) => node.id !== stripe.id),
    {
      id: legacyId,
      type: 'service',
      name: 'LegacyBillingService',
      module: 'PaymentsModule',
      source: { file: 'src/payments/legacy-billing.service.ts', line: 4, column: 1 },
      confidence: 'certain',
    },
  ],
  edges: [
    ...current.edges.filter((edge) => edge.source !== stripe.id && edge.target !== stripe.id),
    {
      id: edgeId('contains', paymentsModule.id, legacyId),
      type: 'contains',
      source: paymentsModule.id,
      target: legacyId,
      confidence: 'certain',
    },
    {
      id: edgeId('injects', paymentsService.id, legacyId),
      type: 'injects',
      source: paymentsService.id,
      target: legacyId,
      confidence: 'certain',
    },
  ],
};

await writeSnapshot(baseline, outputPath);
stdout.write(`Prepared demo baseline: ${outputPath}\n`);

function requiredNode(nodes, name) {
  const node = nodes.get(name);
  if (!node) throw new Error(`Demo architecture does not contain ${name}`);
  return node;
}
