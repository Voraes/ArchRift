# Contributing to ArchRift

Thanks for helping improve ArchRift. Contributions should stay focused on architecture
intelligence for TypeScript and NestJS: semantic analysis, graph intelligence, rules, snapshots,
diffs, impact analysis, visualization, and pull-request reporting.

## Development setup

Use Node.js 20 or newer and the pnpm version declared in `package.json`.

```sh
corepack enable
pnpm install
pnpm check
```

Run the demo analyzer or viewer while developing:

```sh
pnpm analyze:demo
pnpm prepare:demo
pnpm inspect:demo
```

## Making a change

1. Add or update tests that assert architecture output or user-visible behavior.
2. Keep framework-specific semantics out of `@archrift/core`.
3. Preserve deterministic output: do not add timestamps or filesystem-order-dependent data.
4. Treat analyzed repositories as untrusted input. Never execute their source or package scripts.
5. Run `pnpm check` before opening a pull request.

Analyzer changes should include a minimal fixture demonstrating the supported syntax. UI changes
should preserve keyboard access, readable empty states, and both light and dark themes.

## Pull requests

Describe the behavior changed, why it belongs in scope, and how it was verified. Keep pull requests
small enough to review. Breaking graph-schema or configuration changes must explain their migration
path.
