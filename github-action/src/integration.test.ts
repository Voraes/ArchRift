import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { runArchitectureAction } from './run.js';

const fixtures = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../packages/cli/src/__fixtures__',
);

describe('architecture action integration', () => {
  const temporaryRoots: string[] = [];

  afterEach(async () => {
    await Promise.all(
      temporaryRoots.splice(0).map((path) => rm(path, { recursive: true, force: true })),
    );
  });

  it('compares real git revisions and fails a blocking head violation', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-action-integration-'));
    temporaryRoots.push(root);
    const project = join(root, 'project');
    git(root, 'init');
    git(root, 'config', 'user.email', 'test@archrift.dev');
    git(root, 'config', 'user.name', 'ArchRift Test');
    await cp(join(fixtures, 'baseline-nestjs'), project, { recursive: true });
    git(root, 'add', '.');
    git(root, 'commit', '-m', 'baseline');
    const baseSha = git(root, 'rev-parse', 'HEAD').trim();

    await rm(project, { recursive: true });
    await cp(join(fixtures, 'violating-nestjs'), project, { recursive: true });
    git(root, 'add', '--all');
    git(root, 'commit', '-m', 'head');
    const headSha = git(root, 'rev-parse', 'HEAD').trim();
    const eventPath = join(root, 'event.json');
    const summaryPath = join(root, 'summary.md');
    const outputPath = join(root, 'outputs.txt');
    await writeFile(
      eventPath,
      JSON.stringify({
        number: 7,
        repository: { full_name: 'archrift/integration' },
        pull_request: { base: { sha: baseSha }, head: { sha: headSha } },
      }),
      'utf8',
    );

    await expect(
      runArchitectureAction({
        GITHUB_WORKSPACE: root,
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_STEP_SUMMARY: summaryPath,
        GITHUB_OUTPUT: outputPath,
        'INPUT_PROJECT-PATH': 'project',
        INPUT_COMMENT: 'false',
      }),
    ).resolves.toBe(1);

    const summary = await readFile(summaryPath, 'utf8');
    expect(summary).toContain('**Risk / Impact: HIGH**');
    expect(summary).toContain('controllers-must-not-access-repositories');
    expect(await readFile(outputPath, 'utf8')).toContain('violations<<');
  });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}
