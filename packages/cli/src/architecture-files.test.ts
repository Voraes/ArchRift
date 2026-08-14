import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { readSnapshot } from './architecture-files.js';

describe('architecture snapshot files', () => {
  it('reports missing snapshots clearly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-snapshot-'));
    try {
      await expect(readSnapshot(join(root, 'missing.json'))).rejects.toThrow(
        'Architecture snapshot was not found',
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('rejects dangling graph references and invalid diagnostics', async () => {
    const root = await mkdtemp(join(tmpdir(), 'archrift-snapshot-'));
    const path = join(root, 'snapshot.json');
    try {
      await writeFile(
        path,
        JSON.stringify({
          schemaVersion: 1,
          project: { name: 'invalid', root: '.' },
          nodes: [],
          edges: [
            {
              id: 'dangling',
              type: 'injects',
              source: 'missing-a',
              target: 'missing-b',
              confidence: 'certain',
            },
          ],
          endpoints: [],
          diagnostics: [{ severity: 'notice', code: 'bad', message: 'bad' }],
        }),
        'utf8',
      );
      await expect(readSnapshot(path)).rejects.toThrow('Invalid architecture snapshot schema');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
