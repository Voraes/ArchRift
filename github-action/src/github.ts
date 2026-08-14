import { architectureReportMarker } from '@archrift/reporter';

interface IssueComment {
  readonly id: number;
  readonly body: string | null;
  readonly authorType: string;
}

export type FetchImplementation = typeof fetch;

export class GitHubClient {
  constructor(
    private readonly token: string,
    private readonly apiUrl: string,
    private readonly request: FetchImplementation = fetch,
  ) {}

  async upsertPullRequestReport(
    repository: string,
    pullRequestNumber: number,
    report: string,
  ): Promise<'created' | 'updated'> {
    const [owner, repo] = repository.split('/');
    if (!owner || !repo) throw new Error(`Invalid GitHub repository name: ${repository}`);
    const comments = await this.listComments(owner, repo, pullRequestNumber);
    const previous = comments.find(
      (comment) => comment.authorType === 'Bot' && comment.body?.includes(architectureReportMarker),
    );
    if (previous) {
      await this.api(`/repos/${owner}/${repo}/issues/comments/${String(previous.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: report }),
      });
      return 'updated';
    }
    await this.api(`/repos/${owner}/${repo}/issues/${String(pullRequestNumber)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: report }),
    });
    return 'created';
  }

  private async listComments(
    owner: string,
    repo: string,
    pullRequestNumber: number,
  ): Promise<readonly IssueComment[]> {
    const comments: IssueComment[] = [];
    for (let page = 1; page <= 10; page += 1) {
      const response = await this.api(
        `/repos/${owner}/${repo}/issues/${String(pullRequestNumber)}/comments?per_page=100&page=${String(page)}`,
      );
      if (!Array.isArray(response))
        throw new Error('GitHub returned an invalid issue comments response');
      const pageComments = response.map(parseComment);
      comments.push(...pageComments);
      if (pageComments.length < 100) break;
    }
    return comments;
  }

  private async api(path: string, init: RequestInit = {}): Promise<unknown> {
    const response = await this.request(`${this.apiUrl.replace(/\/$/, '')}${path}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(20_000),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'archrift-action',
        'X-GitHub-Api-Version': '2026-03-10',
      },
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 1000);
      throw new Error(
        `GitHub API ${init.method ?? 'GET'} ${path} failed (${String(response.status)}): ${detail}`,
      );
    }
    if (response.status === 204) return undefined;
    return response.json();
  }
}

function parseComment(value: unknown): IssueComment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('GitHub returned an invalid issue comment');
  }
  const comment = value as Readonly<Record<string, unknown>>;
  const user = comment.user;
  const authorType =
    user && typeof user === 'object' && !Array.isArray(user)
      ? (user as Readonly<Record<string, unknown>>).type
      : undefined;
  if (
    typeof comment.id !== 'number' ||
    (comment.body !== null && typeof comment.body !== 'string') ||
    typeof authorType !== 'string'
  ) {
    throw new Error('GitHub returned an invalid issue comment');
  }
  return {
    id: comment.id,
    body: comment.body,
    authorType,
  };
}
