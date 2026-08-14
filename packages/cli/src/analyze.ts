import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { analyzeNestJsArchitecture } from '@archrift/analyzer-nestjs';
import { serializeGraph, type ArchitectureGraph } from '@archrift/core';

export interface AnalyzeOptions {
  readonly output: string;
  readonly stdout?: boolean;
}

export async function analyzeProject(
  projectPath: string,
  options: AnalyzeOptions,
): Promise<ArchitectureGraph> {
  const graph = await analyzeArchitecture(projectPath);
  const serialized = serializeGraph(graph);
  if (options.stdout) {
    process.stdout.write(serialized);
  } else {
    const outputPath = resolve(options.output);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, serialized, 'utf8');
  }
  return graph;
}

export async function analyzeArchitecture(projectPath: string): Promise<ArchitectureGraph> {
  return analyzeNestJsArchitecture(projectPath);
}

export function formatSummary(graph: ArchitectureGraph, output?: string): string {
  const count = (type: ArchitectureGraph['nodes'][number]['type']): number =>
    graph.nodes.filter((node) => node.type === type).length;
  const dependencies = graph.edges.filter((edge) =>
    ['imports', 'injects', 'publishes', 'consumes'].includes(edge.type),
  ).length;
  const lines = [
    'Architecture analysis complete',
    '',
    `Modules:       ${count('module')}`,
    `Controllers:   ${count('controller')}`,
    `Services:      ${count('service')}`,
    `Providers:     ${count('provider') + count('repository')}`,
    `Dependencies:  ${dependencies}`,
    `Endpoints:     ${graph.endpoints.length}`,
    `Events:        ${count('event')}`,
  ];
  if (output) lines.push('', `Snapshot:      ${output}`);
  if (graph.diagnostics.length > 0) lines.push(`Diagnostics:   ${graph.diagnostics.length}`);
  return lines.join('\n');
}
