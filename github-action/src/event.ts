export interface PullRequestContext {
  readonly baseSha: string;
  readonly headSha: string;
  readonly pullRequestNumber?: number;
  readonly repository?: string;
}

export function selectPullRequestContext(
  event: unknown,
  overrides: { readonly baseSha?: string; readonly headSha?: string } = {},
  repositoryFallback?: string,
): PullRequestContext {
  const root = record(event);
  const pullRequest = record(root.pull_request);
  const base = record(pullRequest.base);
  const head = record(pullRequest.head);
  const repository = record(root.repository);
  const baseSha = revision(overrides.baseSha ?? base.sha, 'base');
  const headSha = revision(overrides.headSha ?? head.sha, 'head');
  const pullRequestNumber = positiveInteger(root.number);
  const repositoryName = stringValue(repository.full_name) ?? repositoryFallback;
  if (repositoryName && !validRepository(repositoryName)) {
    throw new Error(`Invalid GitHub repository name: ${repositoryName}`);
  }
  return {
    baseSha,
    headSha,
    ...(pullRequestNumber ? { pullRequestNumber } : {}),
    ...(repositoryName ? { repository: repositoryName } : {}),
  };
}

function validRepository(value: string): boolean {
  const parts = value.split('/');
  return (
    parts.length === 2 &&
    parts.every((part) => part !== '.' && part !== '..' && /^[A-Za-z0-9_.-]+$/.test(part))
  );
}

function revision(value: unknown, name: string): string {
  if (typeof value !== 'string' || !/^[0-9a-fA-F]{7,40}$/.test(value)) {
    throw new Error(
      `Unable to determine a valid ${name} revision. Run on pull_request or provide ${name}-sha.`,
    );
  }
  return value.toLowerCase();
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function record(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
}
