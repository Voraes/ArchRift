import { describe, expect, it } from 'vitest';
import { safeResolve } from './run.js';

describe('action paths', () => {
  it('keeps user-configured paths inside the archived repository', () => {
    expect(safeResolve('/tmp/repository', 'apps/api', 'project-path')).toBe(
      '/tmp/repository/apps/api',
    );
    expect(() => safeResolve('/tmp/repository', '../secret', 'project-path')).toThrow(
      'must remain within the repository',
    );
    expect(() => safeResolve('/tmp/repository', '/etc/passwd', 'config-path')).toThrow(
      'must be relative',
    );
  });
});
