import { existsSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import type { ProjectContext, SourceLocation } from '@archrift/core';
import { Project, type Node, type SourceFile } from 'ts-morph';

export interface TypeScriptProject {
  readonly project: Project;
  readonly root: string;
  readonly sourceFiles: readonly SourceFile[];
}

export function loadTypeScriptProject(context: ProjectContext): TypeScriptProject {
  const root = resolve(context.root);
  const configuredPath =
    context.useTsconfig !== false && context.tsconfigPath
      ? resolve(root, context.tsconfigPath)
      : undefined;
  const defaultPath = join(root, 'tsconfig.json');
  const tsconfigPath =
    context.useTsconfig === false
      ? undefined
      : (configuredPath ?? (existsSync(defaultPath) ? defaultPath : undefined));
  const project = tsconfigPath
    ? new Project({ tsConfigFilePath: tsconfigPath, skipAddingFilesFromTsConfig: false })
    : new Project({ compilerOptions: { experimentalDecorators: true } });

  if (!tsconfigPath) {
    project.addSourceFilesAtPaths([
      join(root, '**/*.ts'),
      `!${join(root, '**/*.d.ts')}`,
      `!${join(root, 'node_modules/**/*')}`,
      `!${join(root, 'dist/**/*')}`,
      `!${join(root, 'build/**/*')}`,
      `!${join(root, 'coverage/**/*')}`,
      `!${join(root, '.architecture/**/*')}`,
    ]);
  }

  const sourceFiles = project
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile() && isInside(root, file.getFilePath()))
    .sort((left, right) => left.getFilePath().localeCompare(right.getFilePath()));

  return { project, root, sourceFiles };
}

export function projectName(root: string): string {
  const packagePath = join(root, 'package.json');
  if (existsSync(packagePath)) {
    try {
      const parsed = JSON.parse(readFileSync(packagePath, 'utf8')) as { name?: unknown };
      if (typeof parsed.name === 'string' && parsed.name.length > 0) return parsed.name;
    } catch {
      // Package metadata is optional; the directory name remains a stable fallback.
    }
  }
  return basename(root);
}

export function relativeSourcePath(root: string, sourceFile: SourceFile): string {
  return relative(root, sourceFile.getFilePath()).split(sep).join('/');
}

export function sourceLocation(root: string, node: Node): SourceLocation {
  const sourceFile = node.getSourceFile();
  const start = node.getStart();
  const position = sourceFile.getLineAndColumnAtPos(start);
  return {
    file: relativeSourcePath(root, sourceFile),
    line: position.line,
    column: position.column,
  };
}

function isInside(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return path !== '..' && !path.startsWith(`..${sep}`) && !path.startsWith(sep);
}
