import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  architectureEdgeTypes,
  architectureNodeTypes,
  createSnapshot,
  serializeGraph,
  type ArchitectureGraph,
  type ArchitectureSnapshot,
} from '@archrift/core';

const maximumSnapshotBytes = 50 * 1024 * 1024;
const httpMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD', 'ALL']);

export async function writeSnapshot(
  graph: ArchitectureGraph,
  outputPath: string,
): Promise<ArchitectureSnapshot> {
  const snapshot = createSnapshot(graph);
  const absolutePath = resolve(outputPath);
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, serializeGraph(snapshot), 'utf8');
  return snapshot;
}

export async function readSnapshot(path: string): Promise<ArchitectureSnapshot> {
  const absolutePath = resolve(path);
  let fileStat;
  try {
    fileStat = await stat(absolutePath);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      throw new Error(`Architecture snapshot was not found: ${absolutePath}`);
    }
    throw error;
  }
  if (!fileStat.isFile()) throw new Error(`Architecture snapshot is not a file: ${absolutePath}`);
  if (fileStat.size > maximumSnapshotBytes) {
    throw new Error(
      `Architecture snapshot exceeds ${String(maximumSnapshotBytes)} bytes: ${absolutePath}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(absolutePath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid architecture snapshot ${absolutePath}: ${errorMessage(error)}`);
  }
  if (!isArchitectureSnapshot(parsed)) {
    throw new Error(`Invalid architecture snapshot schema: ${absolutePath}`);
  }
  return createSnapshot(parsed);
}

function isArchitectureSnapshot(value: unknown): value is ArchitectureSnapshot {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.project)) return false;
  if (typeof value.project.name !== 'string' || typeof value.project.root !== 'string')
    return false;
  if (!Array.isArray(value.nodes) || !value.nodes.every(isNode)) return false;
  if (!Array.isArray(value.edges) || !value.edges.every(isEdge)) return false;
  if (!Array.isArray(value.endpoints) || !value.endpoints.every(isEndpoint)) return false;
  if (!Array.isArray(value.diagnostics) || !value.diagnostics.every(isDiagnostic)) return false;
  if (!uniqueIds(value.nodes) || !uniqueIds(value.edges) || !uniqueIds(value.endpoints))
    return false;
  const nodeIds = new Set(value.nodes.map((node) => node.id));
  return (
    value.edges.every((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target)) &&
    value.endpoints.every((endpoint) => nodeIds.has(endpoint.controller))
  );
}

function isNode(value: unknown): value is ArchitectureSnapshot['nodes'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.type === 'string' &&
    architectureNodeTypes.includes(value.type as (typeof architectureNodeTypes)[number]) &&
    isConfidence(value.confidence) &&
    (value.module === undefined || typeof value.module === 'string') &&
    (value.source === undefined || isSource(value.source)) &&
    (value.metadata === undefined || isJsonObject(value.metadata))
  );
}

function isEdge(value: unknown): value is ArchitectureSnapshot['edges'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.source === 'string' &&
    typeof value.target === 'string' &&
    typeof value.type === 'string' &&
    architectureEdgeTypes.includes(value.type as (typeof architectureEdgeTypes)[number]) &&
    isConfidence(value.confidence) &&
    (value.location === undefined || isSource(value.location)) &&
    (value.metadata === undefined || isJsonObject(value.metadata))
  );
}

function isEndpoint(value: unknown): value is ArchitectureSnapshot['endpoints'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.controller === 'string' &&
    typeof value.method === 'string' &&
    httpMethods.has(value.method) &&
    typeof value.path === 'string' &&
    typeof value.handler === 'string' &&
    isSource(value.source)
  );
}

function isSource(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.file === 'string' &&
    Number.isInteger(value.line) &&
    Number(value.line) >= 1 &&
    Number.isInteger(value.column) &&
    Number(value.column) >= 1
  );
}

function isDiagnostic(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.severity === 'warning' || value.severity === 'error') &&
    typeof value.code === 'string' &&
    typeof value.message === 'string' &&
    (value.source === undefined || isSource(value.source))
  );
}

function isJsonObject(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const pending: unknown[] = Object.values(value);
  let inspected = 0;
  while (pending.length > 0) {
    const current = pending.pop();
    inspected += 1;
    if (inspected > 1_000_000) return false;
    if (
      current === null ||
      typeof current === 'string' ||
      typeof current === 'boolean' ||
      (typeof current === 'number' && Number.isFinite(current))
    ) {
      continue;
    }
    if (Array.isArray(current)) {
      for (const child of current as unknown[]) pending.push(child);
      continue;
    }
    if (isRecord(current)) {
      pending.push(...Object.values(current));
      continue;
    }
    return false;
  }
  return true;
}

function isConfidence(value: unknown): boolean {
  return value === 'certain' || value === 'inferred' || value === 'uncertain';
}

function uniqueIds(values: readonly unknown[]): boolean {
  const ids = values.flatMap((value) =>
    isRecord(value) && typeof value.id === 'string' ? [value.id] : [],
  );
  return ids.length === new Set(ids).size;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}
