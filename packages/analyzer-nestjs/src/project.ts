import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ArchitectureGraph, ProjectContext } from '@archrift/core';
import { NestJsAnalyzer } from './nest-analyzer.js';

export async function analyzeNestJsArchitecture(
  projectPath: string,
  options: { readonly tsconfigPath?: string; readonly useTsconfig?: boolean } = {},
): Promise<ArchitectureGraph> {
  const root = resolve(projectPath);
  await assertDirectory(root);
  const context: ProjectContext = {
    root,
    ...(options.tsconfigPath ? { tsconfigPath: options.tsconfigPath } : {}),
    ...(options.useTsconfig !== undefined ? { useTsconfig: options.useTsconfig } : {}),
  };
  let graph: ArchitectureGraph;
  try {
    graph = await new NestJsAnalyzer().analyze(context);
  } catch (error) {
    throw new Error(`Unable to analyze NestJS project at ${root}: ${errorMessage(error)}`, {
      cause: error,
    });
  }
  if (!graph.nodes.some((node) => node.type === 'module')) {
    throw new Error(`No NestJS @Module declarations were found in ${root}`);
  }
  return graph;
}

async function assertDirectory(path: string): Promise<void> {
  let metadata;
  try {
    metadata = await stat(path);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      throw new Error(`Project directory does not exist: ${path}`);
    }
    throw error;
  }
  if (!metadata.isDirectory()) throw new Error(`Project path is not a directory: ${path}`);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
