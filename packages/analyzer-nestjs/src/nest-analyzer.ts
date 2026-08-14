import { resolve } from 'node:path';
import {
  ArchitectureGraphBuilder,
  nodeId,
  type ArchitectureAnalyzer,
  type ArchitectureGraph,
  type ArchitectureNodeType,
  type HttpMethod,
  type ProjectContext,
  type SourceLocation,
} from '@archrift/core';
import {
  decoratorNamed,
  decoratorObject,
  decoratorStringArgument,
  literalText,
  loadTypeScriptProject,
  projectName,
  propertyInitializer,
  referencedNames,
  relativeSourcePath,
  sourceLocation,
} from '@archrift/analyzer-typescript';
import { type ClassDeclaration, Node, SyntaxKind, ts } from 'ts-morph';

interface ClassInfo {
  readonly declaration: ClassDeclaration;
  readonly name: string;
  readonly file: string;
  readonly type: ArchitectureNodeType;
  readonly id: string;
  readonly module?: string;
}

interface ModuleMetadata {
  readonly info: ClassInfo;
  readonly imports: readonly string[];
  readonly controllers: readonly string[];
  readonly providers: readonly string[];
  readonly exports: readonly string[];
}

const endpointDecorators = new Map<string, HttpMethod>([
  ['Get', 'GET'],
  ['Post', 'POST'],
  ['Put', 'PUT'],
  ['Patch', 'PATCH'],
  ['Delete', 'DELETE'],
  ['Options', 'OPTIONS'],
  ['Head', 'HEAD'],
  ['All', 'ALL'],
]);

export class NestJsAnalyzer implements ArchitectureAnalyzer {
  async supports(context: ProjectContext): Promise<boolean> {
    const workspace = loadTypeScriptProject(context);
    return workspace.sourceFiles.some((file) =>
      file.getClasses().some((declaration) => decoratorNamed(declaration, 'Module')),
    );
  }

  async analyze(context: ProjectContext): Promise<ArchitectureGraph> {
    const root = resolve(context.root);
    const workspace = loadTypeScriptProject({ ...context, root });
    const builder = new ArchitectureGraphBuilder();
    const declarations = new Map<string, ClassDeclaration>();

    for (const sourceFile of workspace.sourceFiles) {
      for (const declaration of sourceFile.getClasses()) {
        const name = declaration.getName();
        if (!name) continue;
        const existing = declarations.get(name);
        if (existing) {
          builder.addDiagnostic({
            severity: 'warning',
            code: 'ambiguous-class-name',
            message: `Multiple classes named ${name} were found; references resolve to the first declaration`,
            source: sourceLocation(root, declaration),
          });
          continue;
        }
        declarations.set(name, declaration);
      }
      this.#addSyntaxDiagnostics(builder, root, sourceFile);
    }

    const moduleMetadata = this.#readModules(root, declarations);
    const memberships = new Map<string, string>();
    for (const metadata of moduleMetadata) {
      for (const member of [...metadata.controllers, ...metadata.providers]) {
        if (!memberships.has(member)) memberships.set(member, metadata.info.name);
      }
    }

    const classes = this.#classifyClasses(root, declarations, moduleMetadata, memberships);
    const classesByName = new Map(classes.map((info) => [info.name, info]));

    for (const info of classes) {
      builder.addNode({
        id: info.id,
        type: info.type,
        name: info.name,
        ...(info.module ? { module: info.module } : {}),
        source: sourceLocation(root, info.declaration),
        confidence: 'certain',
      });
    }

    this.#addModuleEdges(builder, root, moduleMetadata, classesByName);
    this.#addInjectionEdges(builder, root, classes, classesByName);
    this.#addEndpoints(builder, root, classes);
    this.#addEvents(builder, root, classes);

    return builder.build({ name: projectName(root), root: '.' });
  }

  #readModules(
    root: string,
    declarations: ReadonlyMap<string, ClassDeclaration>,
  ): ModuleMetadata[] {
    const result: ModuleMetadata[] = [];
    for (const [name, declaration] of declarations) {
      const decorator = decoratorNamed(declaration, 'Module');
      if (!decorator) continue;
      const object = decoratorObject(decorator);
      const file = relativeSourcePath(root, declaration.getSourceFile());
      const info: ClassInfo = {
        declaration,
        name,
        file,
        type: 'module',
        id: nodeId('module', file, name),
      };
      result.push({
        info,
        imports: object ? referencedNames(propertyInitializer(object, 'imports')) : [],
        controllers: object ? referencedNames(propertyInitializer(object, 'controllers')) : [],
        providers: object ? referencedNames(propertyInitializer(object, 'providers')) : [],
        exports: object ? referencedNames(propertyInitializer(object, 'exports')) : [],
      });
    }
    return result.sort((left, right) => left.info.id.localeCompare(right.info.id));
  }

  #classifyClasses(
    root: string,
    declarations: ReadonlyMap<string, ClassDeclaration>,
    modules: readonly ModuleMetadata[],
    memberships: ReadonlyMap<string, string>,
  ): ClassInfo[] {
    const moduleNames = new Set(modules.map((metadata) => metadata.info.name));
    const referenced = new Set(
      modules.flatMap((metadata) => [...metadata.controllers, ...metadata.providers]),
    );
    const result: ClassInfo[] = [];

    for (const [name, declaration] of declarations) {
      const type = classify(declaration, name, moduleNames.has(name), referenced.has(name));
      if (!type) continue;
      const file = relativeSourcePath(root, declaration.getSourceFile());
      const module = memberships.get(name);
      result.push({
        declaration,
        name,
        file,
        type,
        id: nodeId(type, file, name),
        ...(module ? { module } : {}),
      });
    }
    return result.sort((left, right) => left.id.localeCompare(right.id));
  }

  #addModuleEdges(
    builder: ArchitectureGraphBuilder,
    root: string,
    modules: readonly ModuleMetadata[],
    classes: ReadonlyMap<string, ClassInfo>,
  ): void {
    for (const metadata of modules) {
      const moduleInfo = classes.get(metadata.info.name);
      if (!moduleInfo) continue;
      for (const name of [...metadata.controllers, ...metadata.providers]) {
        const target = classes.get(name);
        if (target) {
          builder.addEdge({
            type: 'contains',
            source: moduleInfo.id,
            target: target.id,
            location: sourceLocation(root, metadata.info.declaration),
            confidence: 'certain',
          });
        }
      }
      for (const name of metadata.imports) {
        const target = classes.get(name);
        if (target?.type === 'module') {
          builder.addEdge({
            type: 'imports',
            source: moduleInfo.id,
            target: target.id,
            location: sourceLocation(root, metadata.info.declaration),
            confidence: 'certain',
          });
        }
      }
      for (const name of metadata.exports) {
        const target = classes.get(name);
        if (target) {
          builder.addEdge({
            type: 'exports',
            source: moduleInfo.id,
            target: target.id,
            location: sourceLocation(root, metadata.info.declaration),
            confidence: 'certain',
          });
        }
      }
    }
  }

  #addInjectionEdges(
    builder: ArchitectureGraphBuilder,
    root: string,
    classes: readonly ClassInfo[],
    classesByName: ReadonlyMap<string, ClassInfo>,
  ): void {
    for (const info of classes) {
      for (const constructor of info.declaration.getConstructors()) {
        for (const parameter of constructor.getParameters()) {
          const typeName = parameter
            .getTypeNode()
            ?.getText()
            .replace(/^typeof\s+/, '');
          const target = typeName ? classesByName.get(typeName) : undefined;
          if (!target || target.id === info.id) continue;
          builder.addEdge({
            type: 'injects',
            source: info.id,
            target: target.id,
            location: sourceLocation(root, parameter),
            confidence: 'certain',
          });
        }
      }
    }
  }

  #addEndpoints(
    builder: ArchitectureGraphBuilder,
    root: string,
    classes: readonly ClassInfo[],
  ): void {
    for (const info of classes.filter((candidate) => candidate.type === 'controller')) {
      const controllerDecorator = decoratorNamed(info.declaration, 'Controller');
      if (!controllerDecorator) continue;
      const basePath = decoratorStringArgument(controllerDecorator) ?? '';
      for (const method of info.declaration.getMethods()) {
        for (const decorator of method.getDecorators()) {
          const httpMethod = endpointDecorators.get(decorator.getName());
          if (!httpMethod) continue;
          const methodPath = decoratorStringArgument(decorator) ?? '';
          const path = joinRoute(basePath, methodPath);
          builder.addEndpoint({
            id: `${httpMethod}:${path}#${info.name}.${method.getName()}`,
            controller: info.id,
            method: httpMethod,
            path,
            handler: method.getName(),
            source: sourceLocation(root, method),
          });
        }
      }
    }
  }

  #addEvents(builder: ArchitectureGraphBuilder, root: string, classes: readonly ClassInfo[]): void {
    const events = new Map<string, { id: string; source: SourceLocation }>();
    const ensureEvent = (name: string, node: Node): string => {
      const existing = events.get(name);
      if (existing) return existing.id;
      const id = nodeId('event', '<events>', name);
      const source = sourceLocation(root, node);
      events.set(name, { id, source });
      builder.addNode({ id, type: 'event', name, source, confidence: 'inferred' });
      return id;
    };

    for (const info of classes) {
      for (const call of info.declaration.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expression = call.getExpression();
        if (!Node.isPropertyAccessExpression(expression) || expression.getName() !== 'emit')
          continue;
        const firstArgument = call.getArguments()[0];
        const eventName = firstArgument ? literalText(firstArgument) : undefined;
        if (!eventName) continue;
        builder.addEdge({
          type: 'publishes',
          source: info.id,
          target: ensureEvent(eventName, call),
          location: sourceLocation(root, call),
          confidence: 'inferred',
        });
      }

      for (const method of info.declaration.getMethods()) {
        const decorator = method
          .getDecorators()
          .find((candidate) =>
            ['OnEvent', 'EventPattern', 'MessagePattern'].includes(candidate.getName()),
          );
        const eventName = decorator ? decoratorStringArgument(decorator) : undefined;
        if (!decorator || !eventName) continue;
        builder.addEdge({
          type: 'consumes',
          source: ensureEvent(eventName, decorator),
          target: info.id,
          location: sourceLocation(root, decorator),
          confidence: 'certain',
        });
      }
    }
  }

  #addSyntaxDiagnostics(
    builder: ArchitectureGraphBuilder,
    root: string,
    sourceFile: ReturnType<typeof loadTypeScriptProject>['sourceFiles'][number],
  ): void {
    const diagnostics = sourceFile
      .getProject()
      .getProgram()
      .compilerObject.getSyntacticDiagnostics(sourceFile.compilerNode)
      .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
    for (const diagnostic of diagnostics) {
      const node = sourceFile.getDescendantAtPos(diagnostic.start);
      builder.addDiagnostic({
        severity: 'error',
        code: `TS${diagnostic.code}`,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
        ...(node ? { source: sourceLocation(root, node) } : {}),
      });
    }
  }
}

function classify(
  declaration: ClassDeclaration,
  name: string,
  isModule: boolean,
  isReferencedProvider: boolean,
): ArchitectureNodeType | undefined {
  if (isModule) return 'module';
  if (decoratorNamed(declaration, 'Controller')) return 'controller';
  if (!decoratorNamed(declaration, 'Injectable') && !isReferencedProvider) return undefined;
  if (name.endsWith('Repository')) return 'repository';
  if (name.endsWith('Service')) return 'service';
  return 'provider';
}

function joinRoute(base: string, child: string): string {
  const segments = [base, child].flatMap((part) => part.split('/')).filter(Boolean);
  return `/${segments.join('/')}`;
}
