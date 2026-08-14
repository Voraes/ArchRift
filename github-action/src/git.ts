import { lstat, mkdir, readdir, readlink, rm } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { CommandRunner } from './process.js';
import { requireCommand } from './process.js';

export class GitRevisionStore {
  constructor(
    private readonly repositoryRoot: string,
    private readonly temporaryRoot: string,
    private readonly runner: CommandRunner,
  ) {}

  async materialize(revision: string, name: 'base' | 'head'): Promise<string> {
    validateRevision(revision);
    await this.ensureAvailable(revision);
    const target = resolve(this.temporaryRoot, name);
    const archive = resolve(this.temporaryRoot, `${name}.tar`);
    await mkdir(target, { recursive: true });
    await requireCommand(
      this.runner,
      'git',
      ['archive', '--format=tar', `--output=${archive}`, revision],
      this.repositoryRoot,
    );
    await requireCommand(this.runner, 'tar', ['-xf', archive, '-C', target], this.repositoryRoot);
    await rm(archive, { force: true });
    await validateLinks(target, target);
    return target;
  }

  private async ensureAvailable(revision: string): Promise<void> {
    const available = await this.runner.run(
      'git',
      ['cat-file', '-e', `${revision}^{commit}`],
      this.repositoryRoot,
    );
    if (available.exitCode === 0) return;
    await requireCommand(
      this.runner,
      'git',
      ['fetch', '--no-tags', '--depth=1', 'origin', revision],
      this.repositoryRoot,
    );
    await requireCommand(
      this.runner,
      'git',
      ['cat-file', '-e', `${revision}^{commit}`],
      this.repositoryRoot,
    );
  }
}

function validateRevision(revision: string): void {
  if (!/^[0-9a-f]{7,40}$/.test(revision)) throw new Error(`Invalid git revision: ${revision}`);
}

async function validateLinks(root: string, path: string): Promise<void> {
  const metadata = await lstat(path);
  if (metadata.isSymbolicLink()) {
    const link = await readlink(path);
    const target = isAbsolute(link) ? link : resolve(dirname(path), link);
    const relationship = relative(root, target);
    if (relationship === '..' || relationship.startsWith(`..${sep}`) || isAbsolute(relationship)) {
      throw new Error(
        `Archived repository contains an external symbolic link: ${relative(root, path)}`,
      );
    }
    return;
  }
  if (!metadata.isDirectory()) return;
  const children = await readdir(path);
  await Promise.all(children.map((child) => validateLinks(root, resolve(path, child))));
}
