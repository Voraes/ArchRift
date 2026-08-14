# Security policy

## Supported versions

Security fixes are applied to the latest released version of ArchRift.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's **Security → Report a vulnerability**
flow for this repository. Do not open a public issue for a vulnerability that could expose users or
CI credentials.

Include the affected version, a minimal reproduction, the expected impact, and any mitigations you
have identified. You should receive an acknowledgement within five business days.

## Security model

ArchRift treats analyzed repositories as untrusted data. The analyzer reads TypeScript syntax but
does not import application modules, install dependencies, or run repository scripts. The GitHub
Action materializes immutable commits in temporary directories, validates configured paths and
symbolic links, bounds external files, and uses argument-based child processes without a shell.

The local viewer binds to `127.0.0.1` by default and applies a restrictive content security policy.
Do not expose it as a public web service.
