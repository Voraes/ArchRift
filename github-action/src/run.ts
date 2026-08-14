import { appendFile, readFile, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { analyzeNestJsArchitecture } from '@archrift/analyzer-nestjs';
import type { ArchitectureGraph } from '@archrift/core';
import { createArchitectureReview, formatArchitectureReview } from '@archrift/reporter';
import { loadRulesConfig, type ArchitectureRulesConfig } from '@archrift/rules';
import { selectPullRequestContext } from './event.js';
import { GitRevisionStore } from './git.js';
import { GitHubClient } from './github.js';
import { ExecFileCommandRunner } from './process.js';

const maximumEventBytes = 5 * 1024 * 1024;

export type ActionEnvironment = Readonly<Record<string, string | undefined>>;

export async function runArchitectureAction(
  environment: ActionEnvironment = process.env,
): Promise<number> {
  const workspace = required(environment.GITHUB_WORKSPACE, 'GITHUB_WORKSPACE');
  const event = await readEvent(required(environment.GITHUB_EVENT_PATH, 'GITHUB_EVENT_PATH'));
  const baseSha = input(environment, 'base-sha');
  const headSha = input(environment, 'head-sha');
  const context = selectPullRequestContext(
    event,
    {
      ...(baseSha ? { baseSha } : {}),
      ...(headSha ? { headSha } : {}),
    },
    environment.GITHUB_REPOSITORY,
  );
  const projectPath = input(environment, 'project-path') ?? '.';
  const configPath = input(environment, 'config-path') ?? 'archrift.config.yml';
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'archrift-action-'));

  try {
    const revisions = new GitRevisionStore(workspace, temporaryRoot, new ExecFileCommandRunner());
    process.stdout.write(`Analyzing base revision ${context.baseSha.slice(0, 12)}\n`);
    const baselineRoot = await revisions.materialize(context.baseSha, 'base');
    process.stdout.write(`Analyzing head revision ${context.headSha.slice(0, 12)}\n`);
    const headRoot = await revisions.materialize(context.headSha, 'head');
    const baselineProject = safeResolve(baselineRoot, projectPath, 'project-path');
    const headProject = safeResolve(headRoot, projectPath, 'project-path');
    const [baseline, head] = await Promise.all([
      analyzeProject(baselineProject),
      analyzeProject(headProject),
    ]);
    const rules = await loadOptionalRules(safeResolve(headProject, configPath, 'config-path'));
    const review = createArchitectureReview(baseline, head, rules);
    const report = formatArchitectureReview(review, baseline, head);

    await writeSummary(environment.GITHUB_STEP_SUMMARY, report);
    await writeOutputs(environment.GITHUB_OUTPUT, {
      'impact-level': review.impactLevel,
      'affected-components': String(review.affectedComponents.length),
      violations: String(review.currentViolations.length),
      report,
    });
    process.stdout.write(`${report}\n`);

    await publishComment(environment, context, report);
    if (review.blocking) {
      process.stderr.write(
        `Architecture review failed: ${String(review.currentViolations.filter((violation) => violation.blocking).length)} blocking violation(s).\n`,
      );
      return 1;
    }
    return 0;
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

async function analyzeProject(root: string): Promise<ArchitectureGraph> {
  return analyzeNestJsArchitecture(root, { useTsconfig: false });
}

async function loadOptionalRules(path: string): Promise<ArchitectureRulesConfig | undefined> {
  try {
    const metadata = await stat(path);
    if (!metadata.isFile()) throw new Error(`Architecture rules path is not a file: ${path}`);
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return undefined;
    throw error;
  }
  return loadRulesConfig(path);
}

async function publishComment(
  environment: ActionEnvironment,
  context: ReturnType<typeof selectPullRequestContext>,
  report: string,
): Promise<void> {
  if (!booleanInput(environment, 'comment', true)) return;
  const token = input(environment, 'github-token');
  if (!token) {
    process.stdout.write(
      'No github-token was provided; the report is available in the job summary.\n',
    );
    return;
  }
  if (!context.repository || !context.pullRequestNumber) {
    process.stdout.write(
      'No pull request context was found; the report is available in the job summary.\n',
    );
    return;
  }
  try {
    const client = new GitHubClient(token, environment.GITHUB_API_URL ?? 'https://api.github.com');
    const result = await client.upsertPullRequestReport(
      context.repository,
      context.pullRequestNumber,
      report,
    );
    process.stdout.write(`Pull request architecture report ${result}.\n`);
  } catch (error) {
    process.stderr.write(
      `Unable to update the pull request comment; the job summary is still available: ${errorMessage(error)}\n`,
    );
  }
}

async function readEvent(path: string): Promise<unknown> {
  const metadata = await stat(path);
  if (!metadata.isFile()) throw new Error(`GITHUB_EVENT_PATH is not a file: ${path}`);
  if (metadata.size > maximumEventBytes) {
    throw new Error(`GitHub event payload exceeds ${String(maximumEventBytes)} bytes`);
  }
  try {
    return JSON.parse(await readFile(path, 'utf8')) as unknown;
  } catch (error) {
    throw new Error(`Unable to parse the GitHub event payload: ${errorMessage(error)}`);
  }
}

export function safeResolve(root: string, candidate: string, inputName: string): string {
  if (isAbsolute(candidate)) throw new Error(`${inputName} must be relative to the repository`);
  const resolved = resolve(root, candidate);
  const relationship = relative(root, resolved);
  if (
    relationship === '..' ||
    relationship.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
  ) {
    throw new Error(`${inputName} must remain within the repository`);
  }
  return resolved;
}

async function writeSummary(path: string | undefined, report: string): Promise<void> {
  if (path) await appendFile(path, `${report}\n`, 'utf8');
}

async function writeOutputs(
  path: string | undefined,
  outputs: Readonly<Record<string, string>>,
): Promise<void> {
  if (!path) return;
  const chunks: string[] = [];
  for (const [name, value] of Object.entries(outputs)) {
    let delimiter = `archrift_${randomUUID()}`;
    while (value.includes(delimiter)) delimiter = `archrift_${randomUUID()}`;
    chunks.push(`${name}<<${delimiter}\n${value}\n${delimiter}\n`);
  }
  await appendFile(path, chunks.join(''), 'utf8');
}

function input(environment: ActionEnvironment, name: string): string | undefined {
  const value = environment[`INPUT_${name.toUpperCase()}`]?.trim();
  if (!value) return undefined;
  return value;
}

function booleanInput(
  environment: ActionEnvironment,
  name: string,
  defaultValue: boolean,
): boolean {
  const value = input(environment, name);
  if (value === undefined) return defaultValue;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be "true" or "false"`);
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
