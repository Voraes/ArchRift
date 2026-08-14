import { readFile, stat } from 'node:fs/promises';
import {
  architectureEdgeTypes,
  architectureNodeTypes,
  type ArchitectureEdgeType,
} from '@archrift/core';
import { parse } from 'yaml';
import type {
  ArchitectureNodeSelector,
  ArchitectureRule,
  ArchitectureRulesConfig,
} from './types.js';

const maximumConfigBytes = 1024 * 1024;

export async function loadRulesConfig(path: string): Promise<ArchitectureRulesConfig> {
  let fileStat;
  try {
    fileStat = await stat(path);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      throw new Error(`Architecture rules file was not found: ${path}`);
    }
    throw error;
  }
  if (!fileStat.isFile()) throw new Error(`Architecture rules path is not a file: ${path}`);
  if (fileStat.size > maximumConfigBytes) {
    throw new Error(`Architecture rules file exceeds ${String(maximumConfigBytes)} bytes: ${path}`);
  }
  return parseRulesConfig(await readFile(path, 'utf8'), path);
}

export function parseRulesConfig(
  source: string,
  fileName = 'architecture rules',
): ArchitectureRulesConfig {
  let document: unknown;
  try {
    document = parse(source);
  } catch (error) {
    throw new Error(`${fileName}: invalid YAML: ${errorMessage(error)}`);
  }
  const root = objectValue(document, fileName);
  assertAllowedKeys(root, ['rules'], fileName);
  if (!Array.isArray(root.rules)) throw new Error(`${fileName}: "rules" must be an array`);
  const rules = root.rules.map((candidate, index) => parseRule(candidate, index, fileName));
  const names = new Set<string>();
  for (const rule of rules) {
    if (names.has(rule.name)) throw new Error(`${fileName}: duplicate rule name "${rule.name}"`);
    names.add(rule.name);
  }
  return { rules };
}

function parseRule(candidate: unknown, index: number, fileName: string): ArchitectureRule {
  const context = `${fileName}: rules[${String(index)}]`;
  const value = objectValue(candidate, context);
  assertAllowedKeys(
    value,
    ['name', 'from', 'disallow', 'relationships', 'severity', 'blocking'],
    context,
  );
  const name = nonEmptyString(value.name, `${context}.name`);
  const severity =
    value.severity === undefined
      ? 'error'
      : enumValue(value.severity, ['warning', 'error'], `${context}.severity`);
  const blocking =
    value.blocking === undefined
      ? severity === 'error'
      : booleanValue(value.blocking, `${context}.blocking`);
  const relationships =
    value.relationships === undefined
      ? undefined
      : arrayValue(value.relationships, `${context}.relationships`).map(
          (relationship, relationshipIndex) =>
            enumValue(
              relationship,
              architectureEdgeTypes,
              `${context}.relationships[${String(relationshipIndex)}]`,
            ),
        );
  return {
    name,
    from: parseSelector(value.from, `${context}.from`),
    disallow: parseSelector(value.disallow, `${context}.disallow`),
    ...(relationships ? { relationships } : {}),
    severity,
    blocking,
  };
}

function parseSelector(candidate: unknown, context: string): ArchitectureNodeSelector {
  const value = objectValue(candidate, context);
  assertAllowedKeys(value, ['type', 'name', 'module'], context);
  const type =
    value.type === undefined
      ? undefined
      : enumValue(value.type, architectureNodeTypes, `${context}.type`);
  const name = value.name === undefined ? undefined : nonEmptyString(value.name, `${context}.name`);
  const module =
    value.module === undefined ? undefined : nonEmptyString(value.module, `${context}.module`);
  if (!type && !name && !module) {
    throw new Error(`${context} must specify at least one of "type", "name", or "module"`);
  }
  return {
    ...(type ? { type } : {}),
    ...(name ? { name } : {}),
    ...(module ? { module } : {}),
  };
}

function objectValue(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${context} must be an object`);
  }
  return value as Record<string, unknown>;
}

function arrayValue(value: unknown, context: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${context} must be an array`);
  return value;
}

function nonEmptyString(value: unknown, context: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${context} must be a non-empty string`);
  }
  return value.trim();
}

function booleanValue(value: unknown, context: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${context} must be a boolean`);
  return value;
}

function enumValue<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
  context: string,
): T[number] {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new Error(`${context} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

function assertAllowedKeys(
  value: Readonly<Record<string, unknown>>,
  allowed: readonly string[],
  context: string,
): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) throw new Error(`${context} contains unknown field "${unknown[0]}"`);
}

export type ParsedArchitectureEdgeType = ArchitectureEdgeType;
