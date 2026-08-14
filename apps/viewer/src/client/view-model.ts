import dagre from '@dagrejs/dagre';
import {
  ArchitectureGraphIndex,
  dependencyEdgeTypes,
  type ArchitectureEdge,
  type ArchitectureDiff,
  type ArchitectureGraph,
  type ArchitectureViolation,
  type ImpactAnalysis,
  type ArchitectureNode,
  type ArchitectureNodeType,
} from '@archrift/core';
import type { Edge, Node } from '@xyflow/react';

export type ViewMode = 'modules' | 'components';

export interface ViewerNodeData extends Record<string, unknown> {
  readonly architectureId: string;
  readonly label: string;
  readonly category: ArchitectureNodeType;
  readonly module?: string;
  readonly count?: number;
  readonly inCycle: boolean;
  readonly change?: 'added' | 'removed' | 'affected';
  readonly impact?: 'subject' | 'direct' | 'transitive';
  readonly violation?: boolean;
}

export interface ViewerEdgeData extends Record<string, unknown> {
  readonly architectureSource: string;
  readonly architectureTarget: string;
  readonly relationship: string;
  readonly change?: 'added' | 'removed';
  readonly impact?: 'direct' | 'transitive';
  readonly violation?: boolean;
}

export function buildDiffViewerModel(
  current: ArchitectureGraph,
  baseline: ArchitectureGraph,
  diff: ArchitectureDiff,
): ViewerModel {
  const merged = mergeGraphs(current, baseline);
  const model = buildComponentModel(
    merged,
    new Set(architectureTypesWithoutModules(merged)),
    '',
    new Set(new ArchitectureGraphIndex(merged).cycles().flat()),
  );
  const addedNodes = new Set([...diff.nodes.added, ...diff.events.added].map((node) => node.id));
  const removedNodes = new Set(
    [...diff.nodes.removed, ...diff.events.removed].map((node) => node.id),
  );
  const affectedNodes = new Set(
    [...diff.edges.added, ...diff.edges.removed].flatMap((edge) => [edge.source, edge.target]),
  );
  const addedEdges = new Set(diff.edges.added.map((edge) => edge.id));
  const removedEdges = new Set(diff.edges.removed.map((edge) => edge.id));
  return {
    nodes: model.nodes.map((node) => {
      let change: ViewerNodeData['change'];
      if (addedNodes.has(node.id)) change = 'added';
      else if (removedNodes.has(node.id)) change = 'removed';
      else if (
        affectedNodes.has(node.id) ||
        model.nodes.some(
          (candidate) =>
            candidate.parentId === node.id &&
            (addedNodes.has(candidate.id) ||
              removedNodes.has(candidate.id) ||
              affectedNodes.has(candidate.id)),
        )
      ) {
        change = 'affected';
      }
      return { ...node, data: { ...node.data, ...(change ? { change } : {}) } };
    }),
    edges: model.edges.map((edge) => ({
      ...edge,
      data: {
        ...requiredEdgeData(edge),
        ...(addedEdges.has(edge.id)
          ? { change: 'added' as const }
          : removedEdges.has(edge.id)
            ? { change: 'removed' as const }
            : {}),
      },
    })),
  };
}

export function applyImpact(model: ViewerModel, impact: ImpactAnalysis): ViewerModel {
  const direct = new Set(impact.directDependents);
  const transitive = new Set(impact.transitiveDependents);
  return {
    nodes: model.nodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        ...(node.id === impact.subject
          ? { impact: 'subject' as const }
          : direct.has(node.id)
            ? { impact: 'direct' as const }
            : transitive.has(node.id)
              ? { impact: 'transitive' as const }
              : {}),
      },
    })),
    edges: model.edges.map((edge) => ({
      ...edge,
      data: {
        ...requiredEdgeData(edge),
        ...(direct.has(edge.source) && edge.target === impact.subject
          ? { impact: 'direct' as const }
          : (transitive.has(edge.source) &&
                (direct.has(edge.target) || transitive.has(edge.target))) ||
              (direct.has(edge.source) && transitive.has(edge.target))
            ? { impact: 'transitive' as const }
            : {}),
      },
    })),
  };
}

export function applyViolations(
  model: ViewerModel,
  violations: readonly ArchitectureViolation[],
): ViewerModel {
  const nodeIds = new Set(violations.flatMap((violation) => [violation.source, violation.target]));
  const edgeIds = new Set(violations.map((violation) => violation.edge));
  return {
    nodes: model.nodes.map((node) => ({
      ...node,
      data: { ...node.data, ...(nodeIds.has(node.id) ? { violation: true } : {}) },
    })),
    edges: model.edges.map((edge) => ({
      ...edge,
      data: {
        ...requiredEdgeData(edge),
        ...(edgeIds.has(edge.id) ? { violation: true } : {}),
      },
    })),
  };
}

export interface ViewerModel {
  readonly nodes: readonly Node<ViewerNodeData>[];
  readonly edges: readonly Edge<ViewerEdgeData>[];
}

const moduleWidth = 286;
const childHeight = 62;

export function buildViewerModel(
  graph: ArchitectureGraph,
  mode: ViewMode,
  visibleTypes: ReadonlySet<ArchitectureNodeType>,
  query: string,
): ViewerModel {
  const cycleIds = new Set(new ArchitectureGraphIndex(graph).cycles().flat());
  return mode === 'modules'
    ? buildModuleModel(graph, query, cycleIds)
    : buildComponentModel(graph, visibleTypes, query, cycleIds);
}

function buildModuleModel(
  graph: ArchitectureGraph,
  query: string,
  cycleIds: ReadonlySet<string>,
): ViewerModel {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const allModules = graph.nodes.filter((node) => node.type === 'module');
  const matchingModules = allModules.filter((module) => {
    if (!normalizedQuery) return true;
    return (
      module.name.toLocaleLowerCase().includes(normalizedQuery) ||
      graph.nodes.some(
        (node) =>
          node.module === module.name && node.name.toLocaleLowerCase().includes(normalizedQuery),
      )
    );
  });
  const moduleIds = new Set(matchingModules.map((node) => node.id));
  const moduleByName = new Map(allModules.map((node) => [node.name, node]));
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const eventNodes = graph.nodes.filter(
    (node) =>
      node.type === 'event' &&
      (!normalizedQuery || node.name.toLocaleLowerCase().includes(normalizedQuery)),
  );
  const visibleIds = new Set([...moduleIds, ...eventNodes.map((node) => node.id)]);
  const nodes: Node<ViewerNodeData>[] = [...matchingModules, ...eventNodes].map((node) => ({
    id: node.id,
    type: node.type === 'module' ? 'moduleNode' : 'architectureNode',
    position: { x: 0, y: 0 },
    data: {
      architectureId: node.id,
      label: node.name.replace(/Module$/, ''),
      category: node.type,
      ...(node.type === 'module'
        ? { count: graph.nodes.filter((candidate) => candidate.module === node.name).length }
        : {}),
      inCycle: cycleIds.has(node.id),
    },
  }));

  const edges = new Map<string, Edge<ViewerEdgeData>>();
  for (const edge of graph.edges.filter((candidate) => dependencyEdgeTypes.has(candidate.type))) {
    const sourceNode = nodeById.get(edge.source);
    const targetNode = nodeById.get(edge.target);
    if (!sourceNode || !targetNode) continue;
    const source = aggregateNode(sourceNode, moduleByName);
    const target = aggregateNode(targetNode, moduleByName);
    if (
      !source ||
      !target ||
      source === target ||
      !visibleIds.has(source) ||
      !visibleIds.has(target)
    ) {
      continue;
    }
    const id = `${source}->${target}:${edge.type}`;
    if (!edges.has(id)) edges.set(id, viewerEdge(id, source, target, edge));
  }

  return layoutWithDagre(nodes, [...edges.values()]);
}

function buildComponentModel(
  graph: ArchitectureGraph,
  visibleTypes: ReadonlySet<ArchitectureNodeType>,
  query: string,
  cycleIds: ReadonlySet<string>,
): ViewerModel {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const modules = graph.nodes.filter((node) => node.type === 'module');
  const children = graph.nodes.filter(
    (node) =>
      node.type !== 'module' &&
      visibleTypes.has(node.type) &&
      (!normalizedQuery ||
        node.name.toLocaleLowerCase().includes(normalizedQuery) ||
        node.module?.toLocaleLowerCase().includes(normalizedQuery)),
  );
  const childrenByModule = new Map<string, ArchitectureNode[]>();
  for (const child of children) {
    const key = child.module ?? '<unscoped>';
    const bucket = childrenByModule.get(key) ?? [];
    bucket.push(child);
    childrenByModule.set(key, bucket);
  }
  for (const bucket of childrenByModule.values()) bucket.sort(compareNodes);

  const visibleModules = modules
    .filter((module) => childrenByModule.has(module.name))
    .sort(compareNodes);
  const columns = Math.max(1, Math.ceil(Math.sqrt(visibleModules.length)));
  const nodes: Node<ViewerNodeData>[] = [];
  visibleModules.forEach((module, moduleIndex) => {
    const moduleChildren = childrenByModule.get(module.name) ?? [];
    const height = 78 + moduleChildren.length * childHeight;
    const x = (moduleIndex % columns) * (moduleWidth + 88);
    const y = Math.floor(moduleIndex / columns) * 440;
    nodes.push({
      id: module.id,
      type: 'moduleGroup',
      position: { x, y },
      data: {
        architectureId: module.id,
        label: module.name.replace(/Module$/, ''),
        category: 'module',
        count: moduleChildren.length,
        inCycle: cycleIds.has(module.id),
      },
      style: { width: moduleWidth, height },
      selectable: true,
    });
    moduleChildren.forEach((child, childIndex) => {
      nodes.push({
        id: child.id,
        type: 'architectureNode',
        parentId: module.id,
        extent: 'parent',
        position: { x: 14, y: 58 + childIndex * childHeight },
        data: nodeData(child, cycleIds),
      });
    });
  });

  const unscoped = childrenByModule.get('<unscoped>') ?? [];
  unscoped.forEach((node, index) => {
    nodes.push({
      id: node.id,
      type: 'architectureNode',
      position: { x: index * 250, y: Math.ceil(visibleModules.length / columns) * 440 },
      data: nodeData(node, cycleIds),
    });
  });

  const visibleIds = new Set(nodes.map((node) => node.id));
  const edges = graph.edges
    .filter(
      (edge) =>
        dependencyEdgeTypes.has(edge.type) &&
        visibleIds.has(edge.source) &&
        visibleIds.has(edge.target),
    )
    .map((edge) => viewerEdge(edge.id, edge.source, edge.target, edge));
  return { nodes, edges };
}

function aggregateNode(
  node: ArchitectureNode,
  moduleByName: ReadonlyMap<string, ArchitectureNode>,
): string | undefined {
  if (node.type === 'module' || node.type === 'event') return node.id;
  return node.module ? moduleByName.get(node.module)?.id : node.id;
}

function nodeData(node: ArchitectureNode, cycleIds: ReadonlySet<string>): ViewerNodeData {
  return {
    architectureId: node.id,
    label: node.name,
    category: node.type,
    ...(node.module ? { module: node.module } : {}),
    inCycle: cycleIds.has(node.id),
  };
}

function viewerEdge(
  id: string,
  source: string,
  target: string,
  edge: ArchitectureEdge,
): Edge<ViewerEdgeData> {
  return {
    id,
    source,
    target,
    type: 'smoothstep',
    data: {
      architectureSource: edge.source,
      architectureTarget: edge.target,
      relationship: edge.type,
    },
  };
}

function layoutWithDagre(
  nodes: readonly Node<ViewerNodeData>[],
  edges: readonly Edge<ViewerEdgeData>[],
): ViewerModel {
  const layout = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  layout.setGraph({ rankdir: 'LR', ranksep: 110, nodesep: 54, marginx: 30, marginy: 30 });
  for (const node of nodes) layout.setNode(node.id, { width: 220, height: 78 });
  for (const edge of edges) layout.setEdge(edge.source, edge.target);
  dagre.layout(layout);
  return {
    nodes: nodes.map((node) => {
      const position = layout.node(node.id) as { x: number; y: number };
      return { ...node, position: { x: position.x - 110, y: position.y - 39 } };
    }),
    edges,
  };
}

function compareNodes(left: ArchitectureNode, right: ArchitectureNode): number {
  return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
}

function mergeGraphs(current: ArchitectureGraph, baseline: ArchitectureGraph): ArchitectureGraph {
  const nodes = new Map(baseline.nodes.map((node) => [node.id, node]));
  for (const node of current.nodes) nodes.set(node.id, node);
  const edges = new Map(baseline.edges.map((edge) => [edge.id, edge]));
  for (const edge of current.edges) edges.set(edge.id, edge);
  const endpoints = new Map(baseline.endpoints.map((endpoint) => [endpoint.id, endpoint]));
  for (const endpoint of current.endpoints) endpoints.set(endpoint.id, endpoint);
  return {
    ...current,
    nodes: [...nodes.values()].sort((left, right) => left.id.localeCompare(right.id)),
    edges: [...edges.values()].sort((left, right) => left.id.localeCompare(right.id)),
    endpoints: [...endpoints.values()].sort((left, right) => left.id.localeCompare(right.id)),
  };
}

function architectureTypesWithoutModules(
  graph: ArchitectureGraph,
): readonly ArchitectureNodeType[] {
  return [
    ...new Set(graph.nodes.filter((node) => node.type !== 'module').map((node) => node.type)),
  ];
}

function requiredEdgeData(edge: Edge<ViewerEdgeData>): ViewerEdgeData {
  return (
    edge.data ?? {
      architectureSource: edge.source,
      architectureTarget: edge.target,
      relationship: 'depends-on',
    }
  );
}
