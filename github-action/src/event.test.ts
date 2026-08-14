import { describe, expect, it } from 'vitest';
import { selectPullRequestContext } from './event.js';

describe('pull request revision selection', () => {
  const event = {
    number: 42,
    repository: { full_name: 'archrift/archrift' },
    pull_request: {
      base: { sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
      head: { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    },
  };

  it('selects immutable base and head revisions from the pull request event', () => {
    expect(selectPullRequestContext(event)).toEqual({
      baseSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      headSha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      pullRequestNumber: 42,
      repository: 'archrift/archrift',
    });
  });

  it('supports explicit revisions for non-pull-request workflows', () => {
    expect(
      selectPullRequestContext({}, { baseSha: '1234567', headSha: 'abcdef0' }, 'archrift/fixture'),
    ).toEqual({ baseSha: '1234567', headSha: 'abcdef0', repository: 'archrift/fixture' });
  });

  it('rejects symbolic revisions and malformed repository names', () => {
    expect(() => selectPullRequestContext(event, { baseSha: 'main' })).toThrow(
      'valid base revision',
    );
    expect(() =>
      selectPullRequestContext({ ...event, repository: { full_name: '../outside' } }),
    ).toThrow('Invalid GitHub repository');
  });
});
