import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  serializeGraph,
  type ArchitectureGraph,
  type ArchitectureWorkspaceData,
} from '@archrift/core';

export interface ViewerServer {
  readonly url: string;
  close(): Promise<void>;
}

export interface ServeViewerOptions {
  readonly host?: string;
  readonly port?: number;
  readonly open?: boolean;
  readonly assetRoot?: string;
}

const contentTypes: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export async function serveViewer(
  input: ArchitectureGraph | ArchitectureWorkspaceData,
  options: ServeViewerOptions = {},
): Promise<ViewerServer> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4173;
  const assetRoot = options.assetRoot ?? fileURLToPath(new URL('../client/', import.meta.url));
  const data =
    'graph' in input ? input : { graph: input, rulesEvaluated: false, violations: [], impacts: [] };
  const graphJson = serializeGraph(data.graph);
  const workspaceJson = `${JSON.stringify(data, null, 2)}\n`;
  const server = createServer((request, response) => {
    void handleRequest(
      assetRoot,
      graphJson,
      workspaceJson,
      request.method ?? 'GET',
      request.url ?? '/',
      response,
    ).catch((error: unknown) => {
      process.stderr.write(
        `ArchRift viewer request failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      if (!response.headersSent) response.writeHead(500);
      response.end('Internal server error');
    });
  });

  await new Promise<void>((resolveListen, reject) => {
    const onError = (error: Error): void => {
      reject(new Error(`Unable to start the viewer on ${host}:${String(port)}: ${error.message}`));
    };
    server.once('error', onError);
    server.listen(port, host, () => {
      server.off('error', onError);
      resolveListen();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  const url = `http://${host}:${String(actualPort)}`;
  if (options.open !== false) openBrowser(url);

  return {
    url,
    close: () =>
      new Promise<void>((resolveClose, reject) => {
        server.close((error) => (error ? reject(error) : resolveClose()));
      }),
  };
}

export function resolveAssetPath(root: string, requestPath: string): string | undefined {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(requestPath, 'http://localhost').pathname);
  } catch {
    return undefined;
  }
  if (pathname.includes('\0')) return undefined;
  const candidate = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
  const relativePath = relative(root, candidate);
  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    relativePath.startsWith(sep)
  ) {
    return undefined;
  }
  return candidate;
}

async function handleRequest(
  assetRoot: string,
  graphJson: string,
  workspaceJson: string,
  requestMethod: string,
  requestPath: string,
  response: ServerResponse,
): Promise<void> {
  setSecurityHeaders(response);
  if (requestMethod !== 'GET') {
    response.writeHead(405, { allow: 'GET' });
    response.end('Method not allowed');
    return;
  }
  if (new URL(requestPath, 'http://localhost').pathname === '/architecture.json') {
    response.writeHead(200, { 'content-type': contentTypes['.json'] });
    response.end(graphJson);
    return;
  }
  if (new URL(requestPath, 'http://localhost').pathname === '/viewer-data.json') {
    response.writeHead(200, { 'content-type': contentTypes['.json'] });
    response.end(workspaceJson);
    return;
  }

  const assetPath = resolveAssetPath(assetRoot, requestPath);
  if (!assetPath) {
    response.writeHead(400);
    response.end('Invalid request path');
    return;
  }

  try {
    const assetStat = await stat(assetPath);
    if (!assetStat.isFile()) throw new Error('Not a file');
    response.writeHead(200, {
      'content-type': contentTypes[extname(assetPath)] ?? 'application/octet-stream',
      'cache-control': extname(assetPath) === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    const stream = createReadStream(assetPath);
    stream.once('error', () => response.destroy());
    stream.pipe(response);
  } catch {
    if (!extname(new URL(requestPath, 'http://localhost').pathname)) {
      try {
        const index = await readFile(resolve(assetRoot, 'index.html'));
        response.writeHead(200, { 'content-type': contentTypes['.html'] });
        response.end(index);
        return;
      } catch {
        // The normal not-found response below also covers a missing client build.
      }
    }
    response.writeHead(404);
    response.end('Not found');
  }
}

function setSecurityHeaders(response: ServerResponse): void {
  response.setHeader(
    'content-security-policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'",
  );
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('referrer-policy', 'no-referrer');
  response.setHeader('x-frame-options', 'DENY');
}

function openBrowser(url: string): void {
  const command =
    process.platform === 'darwin'
      ? { executable: 'open', arguments: [url] }
      : process.platform === 'win32'
        ? { executable: 'cmd', arguments: ['/c', 'start', '', url] }
        : { executable: 'xdg-open', arguments: [url] };
  const child = spawn(command.executable, command.arguments, { detached: true, stdio: 'ignore' });
  child.once('error', (error) => {
    process.stderr.write(`ArchRift could not open a browser automatically: ${error.message}\n`);
  });
  child.unref();
}
