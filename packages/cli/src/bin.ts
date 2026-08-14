#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';
import { analyzeImpact } from '@archrift/core';
import { loadRulesConfig } from '@archrift/rules';
import { serveViewer } from '@archrift/viewer';
import { analyzeArchitecture, analyzeProject, formatSummary } from './analyze.js';
import { readSnapshot, writeSnapshot } from './architecture-files.js';
import { formatDiff, formatImpact, formatViolations } from './reporting.js';
import { createWorkspaceData } from './workspace.js';

const program = new Command()
  .name('archrift')
  .description('Architecture intelligence for NestJS applications')
  .version('0.1.0')
  .showHelpAfterError('(run with --help for usage)')
  .showSuggestionAfterError()
  .configureHelp({ sortOptions: true, sortSubcommands: true });

program
  .command('analyze')
  .description('Analyze a NestJS project and create a deterministic architecture snapshot')
  .argument('[path]', 'project directory', '.')
  .option('-o, --output <file>', 'snapshot output path', 'architecture.json')
  .option('--stdout', 'write the JSON snapshot to standard output')
  .action(async (path: string, options: { output: string; stdout?: boolean }) => {
    const graph = await analyzeProject(path, options);
    if (!options.stdout) process.stdout.write(`${formatSummary(graph, options.output)}\n`);
  });

program
  .command('snapshot')
  .description('Create a deterministic architecture snapshot for version control')
  .argument('[path]', 'project directory', '.')
  .option('-o, --output <file>', 'snapshot output path')
  .action(async (path: string, options: { output?: string }) => {
    const root = resolve(path);
    const output = options.output
      ? resolve(options.output)
      : resolve(root, '.architecture/snapshot.json');
    const graph = await analyzeArchitecture(root);
    await writeSnapshot(graph, output);
    process.stdout.write(`${formatSummary(graph)}\n\nSnapshot:      ${output}\n`);
  });

program
  .command('diff')
  .description('Compare a NestJS project with an architecture snapshot')
  .argument('[path]', 'project directory', '.')
  .option('-b, --baseline <file>', 'baseline snapshot path')
  .option('--json', 'write the architecture diff as JSON')
  .action(async (path: string, options: { baseline?: string; json?: boolean }) => {
    const root = resolve(path);
    const baselinePath = options.baseline
      ? resolve(options.baseline)
      : resolve(root, '.architecture/snapshot.json');
    const [graph, baseline] = await Promise.all([
      analyzeArchitecture(root),
      readSnapshot(baselinePath),
    ]);
    const workspace = createWorkspaceData(graph, { baseline });
    if (!workspace.diff) throw new Error('Architecture diff could not be calculated');
    if (options.json) {
      process.stdout.write(`${JSON.stringify(workspace.diff, null, 2)}\n`);
    } else {
      const affected = new Set(
        workspace.impacts.flatMap((impact) => [
          ...impact.directDependents,
          ...impact.transitiveDependents,
        ]),
      );
      process.stdout.write(
        `${formatDiff(workspace.diff, baseline, graph)}\n\nPotentially affected components: ${String(affected.size)}\n`,
      );
    }
  });

program
  .command('impact')
  .description('Calculate the dependency blast radius of a component')
  .argument('<component>', 'component name or architecture node id')
  .argument('[path]', 'project directory', '.')
  .action(async (component: string, path: string) => {
    const graph = await analyzeArchitecture(path);
    const matches = graph.nodes.filter((node) => node.id === component || node.name === component);
    if (matches.length === 0) throw new Error(`Architecture component was not found: ${component}`);
    if (matches.length > 1)
      throw new Error(`Architecture component name is ambiguous: ${component}`);
    const match = matches[0];
    if (!match) throw new Error(`Architecture component was not found: ${component}`);
    process.stdout.write(`${formatImpact(analyzeImpact(graph, match.id), graph)}\n`);
  });

program
  .command('check')
  .description('Evaluate architecture rules against a NestJS project')
  .argument('[path]', 'project directory', '.')
  .option('-c, --config <file>', 'architecture rules configuration')
  .action(async (path: string, options: { config?: string }) => {
    const root = resolve(path);
    const configPath = resolveConfigPath(root, options.config);
    if (!configPath) throw new Error('No architecture rules file was found');
    const [graph, rules] = await Promise.all([
      analyzeArchitecture(root),
      loadRulesConfig(configPath),
    ]);
    const workspace = createWorkspaceData(graph, { rules });
    process.stdout.write(`${formatViolations(workspace.violations, graph)}\n`);
    if (workspace.violations.some((violation) => violation.blocking)) process.exitCode = 2;
  });

program
  .command('inspect')
  .description('Analyze a NestJS project and open the interactive architecture viewer')
  .argument('[path]', 'project directory', '.')
  .option('-p, --port <number>', 'local viewer port', parsePort, 4173)
  .option('-b, --baseline <file>', 'baseline snapshot path')
  .option('-c, --config <file>', 'architecture rules configuration')
  .option('--no-open', 'do not open the browser automatically')
  .action(
    async (
      path: string,
      options: { port: number; open: boolean; baseline?: string; config?: string },
    ) => {
      const root = resolve(path);
      const baselinePath = resolveOptionalBaseline(root, options.baseline);
      const configPath = resolveConfigPath(root, options.config);
      const [graph, baseline, rules] = await Promise.all([
        analyzeArchitecture(root),
        baselinePath ? readSnapshot(baselinePath) : undefined,
        configPath ? loadRulesConfig(configPath) : undefined,
      ]);
      const workspace = createWorkspaceData(graph, {
        ...(baseline ? { baseline } : {}),
        ...(rules ? { rules } : {}),
      });
      const viewer = await serveViewer(workspace, { port: options.port, open: options.open });
      process.stdout.write(`${formatSummary(graph)}\n\nViewer:        ${viewer.url}\n`);
      const shutdown = (): void => {
        void viewer.close().finally(() => {
          process.exitCode = 0;
        });
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    },
  );

program.parseAsync().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`archrift: ${message}\n`);
  process.exitCode = 1;
});

function parsePort(value: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function resolveOptionalBaseline(root: string, configured: string | undefined): string | undefined {
  if (configured) return resolve(configured);
  const conventional = resolve(root, '.architecture/snapshot.json');
  return existsSync(conventional) ? conventional : undefined;
}

function resolveConfigPath(root: string, configured: string | undefined): string | undefined {
  if (configured) return resolve(configured);
  for (const name of ['archrift.config.yml', 'archrift.config.yaml']) {
    const candidate = resolve(root, name);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}
