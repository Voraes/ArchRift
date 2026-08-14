import { describe, expect, it, vi } from 'vitest';
import { architectureReportMarker } from '@archrift/reporter';
import { GitHubClient } from './github.js';

describe('GitHub report adapter', () => {
  it('updates the existing marked report instead of adding comment noise', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([
          { id: 16, body: `${architectureReportMarker}\nforged`, user: { type: 'User' } },
          { id: 17, body: `${architectureReportMarker}\nold`, user: { type: 'Bot' } },
        ]),
      )
      .mockResolvedValueOnce(jsonResponse({ id: 17, body: 'new' }));
    const client = new GitHubClient('token', 'https://api.github.test', request);

    await expect(
      client.upsertPullRequestReport('archrift/archrift', 9, `${architectureReportMarker}\nnew`),
    ).resolves.toBe('updated');

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toBe(
      'https://api.github.test/repos/archrift/archrift/issues/comments/17',
    );
    expect(request.mock.calls[1]?.[1]).toMatchObject({ method: 'PATCH' });
  });

  it('creates a report when no marked comment exists', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ id: 18, body: 'new' }, 201));
    const client = new GitHubClient('token', 'https://api.github.test/', request);

    await expect(
      client.upsertPullRequestReport('archrift/archrift', 9, `${architectureReportMarker}\nnew`),
    ).resolves.toBe('created');

    expect(request.mock.calls[1]?.[0]).toBe(
      'https://api.github.test/repos/archrift/archrift/issues/9/comments',
    );
    expect(request.mock.calls[1]?.[1]).toMatchObject({ method: 'POST' });
  });

  it('surfaces GitHub API failures', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('forbidden', { status: 403 }));
    const client = new GitHubClient('token', 'https://api.github.test', request);

    await expect(client.upsertPullRequestReport('archrift/archrift', 9, 'report')).rejects.toThrow(
      'failed (403): forbidden',
    );
  });
});

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
