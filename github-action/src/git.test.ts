import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { GitRevisionStore } from './git.js';
import type { CommandResult, CommandRunner } from './process.js';

class RecordingRunner implements CommandRunner {
  readonly calls: { readonly command: string; readonly args: readonly string[] }[] = [];

  constructor(private readonly revisionAvailable: boolean) {}

  run(command: string, args: readonly string[]): Promise<CommandResult> {
    this.calls.push({ command, args });
    const missing =
      command === 'git' &&
      args[0] === 'cat-file' &&
      !this.revisionAvailable &&
      this.calls.filter((call) => call.args[0] === 'cat-file').length === 1;
    return Promise.resolve({ exitCode: missing ? 1 : 0, stdout: '', stderr: '' });
  }
}

describe('git revision materialization', () => {
  const temporaryRoots: string[] = [];

  afterEach(async () => {
    await Promise.all(
      temporaryRoots.splice(0).map((path) => rm(path, { recursive: true, force: true })),
    );
  });

  it('archives an available immutable revision without fetching', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-git-test-'));
    temporaryRoots.push(root);
    const runner = new RecordingRunner(true);
    await new GitRevisionStore(root, root, runner).materialize('a'.repeat(40), 'base');

    expect(runner.calls.map((call) => `${call.command} ${call.args[0] ?? ''}`)).toEqual([
      'git cat-file',
      'git archive',
      'tar -xf',
    ]);
  });

  it('fetches a missing revision by SHA and never invokes a shell', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-git-test-'));
    temporaryRoots.push(root);
    const runner = new RecordingRunner(false);
    await new GitRevisionStore(root, root, runner).materialize('b'.repeat(40), 'head');

    expect(runner.calls[1]).toEqual({
      command: 'git',
      args: ['fetch', '--no-tags', '--depth=1', 'origin', 'b'.repeat(40)],
    });
    expect(runner.calls.every((call) => call.command !== 'sh')).toBe(true);
  });

  it('rejects revision injection before invoking git', async () => {
    const runner = new RecordingRunner(true);
    await expect(
      new GitRevisionStore('/repo', '/tmp/archrift-test', runner).materialize(
        'main; touch /tmp/pwned',
        'base',
      ),
    ).rejects.toThrow('Invalid git revision');
    expect(runner.calls).toHaveLength(0);
  });

  it('rejects archived symbolic links that escape the analysis root', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-git-test-'));
    temporaryRoots.push(root);
    const runner: CommandRunner = {
      async run(command, args) {
        if (command === 'tar') {
          const target = args[3];
          if (!target) throw new Error('Missing extraction target');
          await symlink('../../outside', join(target, 'external'));
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      },
    };

    await expect(
      new GitRevisionStore(root, root, runner).materialize('c'.repeat(40), 'head'),
    ).rejects.toThrow('external symbolic link');
  });
});
