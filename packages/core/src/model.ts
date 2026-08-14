export const architectureNodeTypes = [
  'module',
  'controller',
  'service',
  'provider',
  'repository',
  'external-service',
  'database',
  'event',
  'queue',
] as const;

export type ArchitectureNodeType = (typeof architectureNodeTypes)[number];

export const architectureEdgeTypes = [
  'contains',
  'depends-on',
  'calls',
  'publishes',
  'consumes',
  'imports',
  'injects',
  'exports',
] as const;

export type ArchitectureEdgeType = (typeof architectureEdgeTypes)[number];
export type Confidence = 'certain' | 'inferred' | 'uncertain';
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { readonly [key: string]: JsonValue };

export interface SourceLocation {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

export interface ArchitectureNode {
  readonly id: string;
  readonly type: ArchitectureNodeType;
  readonly name: string;
  readonly module?: string;
  readonly source?: SourceLocation;
  readonly confidence: Confidence;
  readonly metadata?: Readonly<Record<string, JsonValue>>;
}

export interface ArchitectureEdge {
  readonly id: string;
  readonly type: ArchitectureEdgeType;
  readonly source: string;
  readonly target: string;
  readonly location?: SourceLocation;
  readonly confidence: Confidence;
  readonly metadata?: Readonly<Record<string, JsonValue>>;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD' | 'ALL';

export interface HttpEndpoint {
  readonly id: string;
  readonly controller: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly handler: string;
  readonly source: SourceLocation;
}

export interface AnalysisDiagnostic {
  readonly severity: 'warning' | 'error';
  readonly code: string;
  readonly message: string;
  readonly source?: SourceLocation;
}

export interface ArchitectureGraph {
  readonly schemaVersion: 1;
  readonly project: {
    readonly name: string;
    readonly root: string;
  };
  readonly nodes: readonly ArchitectureNode[];
  readonly edges: readonly ArchitectureEdge[];
  readonly endpoints: readonly HttpEndpoint[];
  readonly diagnostics: readonly AnalysisDiagnostic[];
}

export type ArchitectureSnapshot = ArchitectureGraph;

export interface ArchitectureDiff {
  readonly schemaVersion: 1;
  readonly nodes: {
    readonly added: readonly ArchitectureNode[];
    readonly removed: readonly ArchitectureNode[];
  };
  readonly edges: {
    readonly added: readonly ArchitectureEdge[];
    readonly removed: readonly ArchitectureEdge[];
  };
  readonly endpoints: {
    readonly added: readonly HttpEndpoint[];
    readonly removed: readonly HttpEndpoint[];
  };
  readonly events: {
    readonly added: readonly ArchitectureNode[];
    readonly removed: readonly ArchitectureNode[];
  };
  readonly summary: {
    readonly addedNodes: number;
    readonly removedNodes: number;
    readonly addedEdges: number;
    readonly removedEdges: number;
    readonly addedEndpoints: number;
    readonly removedEndpoints: number;
    readonly addedEvents: number;
    readonly removedEvents: number;
  };
}

export interface ImpactAnalysis {
  readonly subject: string;
  readonly directDependents: readonly string[];
  readonly transitiveDependents: readonly string[];
  readonly affectedModules: readonly string[];
  readonly totalAffected: number;
}

export interface ArchitectureViolation {
  readonly id: string;
  readonly rule: string;
  readonly severity: 'warning' | 'error';
  readonly blocking: boolean;
  readonly source: string;
  readonly target: string;
  readonly edge: string;
  readonly path: readonly string[];
  readonly location?: SourceLocation;
  readonly message: string;
}

export interface ArchitectureWorkspaceData {
  readonly graph: ArchitectureGraph;
  readonly baseline?: ArchitectureSnapshot;
  readonly diff?: ArchitectureDiff;
  readonly rulesEvaluated: boolean;
  readonly violations: readonly ArchitectureViolation[];
  readonly impacts: readonly ImpactAnalysis[];
}

export interface ProjectContext {
  readonly root: string;
  readonly tsconfigPath?: string;
  readonly useTsconfig?: boolean;
}

export interface ArchitectureAnalyzer {
  supports(context: ProjectContext): Promise<boolean>;
  analyze(context: ProjectContext): Promise<ArchitectureGraph>;
}
