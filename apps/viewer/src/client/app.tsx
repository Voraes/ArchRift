import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchitectureGraphIndex,
  architectureNodeTypes,
  type ArchitectureNodeType,
  type ArchitectureWorkspaceData,
} from '@archrift/core';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
} from '@xyflow/react';
import {
  AlertTriangle,
  Boxes,
  Filter,
  GitCompareArrows,
  GitFork,
  Layers3,
  Moon,
  Radar,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { AnalysisPanel, type WorkspaceTab } from './analysis-panel.js';
import { DetailsPanel } from './details-panel.js';
import { nodeTypes } from './nodes.js';
import {
  applyImpact,
  applyViolations,
  buildDiffViewerModel,
  buildViewerModel,
  type ViewMode,
  type ViewerEdgeData,
} from './view-model.js';

const filterableTypes = architectureNodeTypes.filter((type) => type !== 'module');

export function App(): React.JSX.Element {
  const [data, setData] = useState<ArchitectureWorkspaceData>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    fetch('/viewer-data.json')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Viewer data returned ${String(response.status)}`);
        return (await response.json()) as ArchitectureWorkspaceData;
      })
      .then(setData)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : String(reason)),
      );
  }, []);

  if (error) return <StatusScreen title="Unable to load architecture" detail={error} error />;
  if (!data)
    return <StatusScreen title="Mapping architecture" detail="Building the system view…" />;
  if (data.graph.nodes.length === 0) {
    return (
      <StatusScreen title="No architecture found" detail="The analysis completed without nodes." />
    );
  }
  return <ArchitectureWorkspace data={data} />;
}

function ArchitectureWorkspace({
  data,
}: {
  readonly data: ArchitectureWorkspaceData;
}): React.JSX.Element {
  const graph = data.graph;
  const [tab, setTab] = useState<WorkspaceTab>('current');
  const [mode, setMode] = useState<ViewMode>('modules');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [selectedImpact, setSelectedImpact] = useState<string | undefined>(
    data.impacts[0]?.subject,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleTypes, setVisibleTypes] = useState<ReadonlySet<ArchitectureNodeType>>(
    () => new Set(filterableTypes),
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark',
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const index = useMemo(() => new ArchitectureGraphIndex(graph), [graph]);
  const cycleCount = index.cycles().length;
  const model = useMemo(() => {
    if (tab === 'changes' && data.diff && data.baseline) {
      return buildDiffViewerModel(graph, data.baseline, data.diff);
    }
    if (tab === 'impact') {
      const base = buildViewerModel(graph, 'components', new Set(filterableTypes), query);
      const impact =
        data.impacts.find((candidate) => candidate.subject === selectedImpact) ?? data.impacts[0];
      return impact ? applyImpact(base, impact) : base;
    }
    if (tab === 'violations') {
      return applyViolations(
        buildViewerModel(graph, 'components', new Set(filterableTypes), query),
        data.violations,
      );
    }
    return buildViewerModel(graph, mode, visibleTypes, query);
  }, [data, graph, mode, query, selectedImpact, tab, visibleTypes]);
  const visibleArchitectureIds = useMemo(
    () => new Set(model.nodes.map((node) => node.data.architectureId)),
    [model.nodes],
  );
  const selectedVisibleId =
    selectedId && visibleArchitectureIds.has(selectedId) ? selectedId : undefined;
  const edges = useMemo(
    () => styleEdges(model.edges, selectedVisibleId, tab),
    [model.edges, selectedVisibleId, tab],
  );
  const nodes = useMemo(
    () =>
      model.nodes.map((node) => ({
        ...node,
        selected: node.data.architectureId === selectedVisibleId,
      })),
    [model.nodes, selectedVisibleId],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setSelectedId(undefined);
        setFiltersOpen(false);
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleType = (type: ArchitectureNodeType): void => {
    setVisibleTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };
  const changeCount = data.diff
    ? Object.values(data.diff.summary).reduce((total, count) => total + count, 0)
    : 0;
  const detailsGraph =
    selectedId && !graph.nodes.some((node) => node.id === selectedId) && data.baseline
      ? data.baseline
      : graph;

  return (
    <main className="app-shell" data-theme={theme}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <img src="/archrift-logo.png" alt="" />
          </span>
          <div>
            <strong>ArchRift</strong>
            <span>{graph.project.name}</span>
          </div>
        </div>

        <label className="search-box">
          <Search size={15} aria-hidden="true" />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search architecture"
            aria-label="Search architecture"
          />
          {query ? (
            <button onClick={() => setQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </label>

        <div className="topbar-actions">
          {cycleCount > 0 ? (
            <div className="cycle-badge" title="Dependency cycles">
              <GitFork size={14} />
              {String(cycleCount)} {cycleCount === 1 ? 'cycle' : 'cycles'}
            </div>
          ) : null}
          <button
            className="icon-button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <nav className="view-tabs" aria-label="Architecture analysis views">
        <TabButton
          active={tab === 'current'}
          onClick={() => setTab('current')}
          icon={<Layers3 size={13} />}
          label="Current architecture"
        />
        <TabButton
          active={tab === 'changes'}
          onClick={() => setTab('changes')}
          icon={<GitCompareArrows size={13} />}
          label="Changes"
          count={changeCount}
        />
        <TabButton
          active={tab === 'impact'}
          onClick={() => setTab('impact')}
          icon={<Radar size={13} />}
          label="Impact"
          count={data.impacts.length}
        />
        <TabButton
          active={tab === 'violations'}
          onClick={() => setTab('violations')}
          icon={<AlertTriangle size={13} />}
          label="Violations"
          count={data.violations.length}
        />
      </nav>

      {tab === 'current' ? (
        <div className="canvas-toolbar">
          <div className="segmented-control" aria-label="Architecture view">
            <button
              className={mode === 'modules' ? 'is-active' : ''}
              onClick={() => setMode('modules')}
              aria-pressed={mode === 'modules'}
            >
              <Boxes size={14} /> Modules
            </button>
            <button
              className={mode === 'components' ? 'is-active' : ''}
              onClick={() => setMode('components')}
              aria-pressed={mode === 'components'}
            >
              <Layers3 size={14} /> Components
            </button>
          </div>
          {mode === 'components' ? (
            <div className="filter-wrap">
              <button
                className={`toolbar-button ${filtersOpen ? 'is-active' : ''}`}
                onClick={() => setFiltersOpen(!filtersOpen)}
                aria-expanded={filtersOpen}
                aria-controls="architecture-filter-menu"
              >
                <Filter size={14} /> Filter
                <span>{String(visibleTypes.size)}</span>
              </button>
              {filtersOpen ? (
                <div className="filter-menu" id="architecture-filter-menu">
                  <div>
                    <strong>Node types</strong>
                    <button onClick={() => setVisibleTypes(new Set(filterableTypes))}>Reset</button>
                  </div>
                  {filterableTypes.map((type) => (
                    <label key={type}>
                      <input
                        type="checkbox"
                        checked={visibleTypes.has(type)}
                        onChange={() => toggleType(type)}
                      />
                      <span className={`legend-dot legend-dot--${type}`} />
                      {type.replace('-', ' ')}
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <AnalysisPanel
          tab={tab}
          data={data}
          selectedImpact={selectedImpact}
          onSelectImpact={(id) => {
            setSelectedImpact(id);
            setSelectedId(id);
          }}
          onSelectNode={setSelectedId}
        />
      )}

      <div className="graph-stage">
        {model.nodes.length > 0 || tab !== 'current' ? (
          <ReactFlowProvider>
            <ReactFlow
              key={`${tab}:${mode}:${query}:${selectedImpact ?? ''}:${[...visibleTypes].join(',')}`}
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: tab === 'current' ? 0.2 : 0.28, maxZoom: 1.15 }}
              minZoom={0.15}
              maxZoom={1.8}
              nodesConnectable={false}
              elevateEdgesOnSelect
              onNodeClick={(_, node) => setSelectedId(node.data.architectureId)}
              onPaneClick={() => setSelectedId(undefined)}
              proOptions={{ hideAttribution: true }}
              aria-label="Interactive architecture graph"
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} />
              <Controls showInteractive={false} position="bottom-left" />
              {model.nodes.length > 5 ? (
                <MiniMap
                  position="bottom-right"
                  pannable
                  zoomable
                  nodeColor={(node) => minimapColor(node.data.category)}
                  maskColor="var(--minimap-mask)"
                />
              ) : null}
            </ReactFlow>
          </ReactFlowProvider>
        ) : (
          <div className="empty-state">
            <Search size={24} />
            <h2>No matching components</h2>
            <p>Clear the search or enable more node types.</p>
            <button onClick={() => setQuery('')}>Clear search</button>
          </div>
        )}
      </div>

      <footer className="statusbar">
        <span>{String(graph.nodes.length)} nodes</span>
        <span>{String(graph.edges.length)} relationships</span>
        <span>{String(graph.endpoints.length)} endpoints</span>
        <span className="statusbar__hint">Select a node to trace its dependencies</span>
      </footer>

      {selectedId ? (
        <DetailsPanel
          graph={detailsGraph}
          nodeId={selectedId}
          onClose={() => setSelectedId(undefined)}
          onSelect={setSelectedId}
        />
      ) : null}
    </main>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly count?: number;
}): React.JSX.Element {
  return (
    <button
      className={active ? 'is-active' : ''}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
    >
      {icon}
      {label}
      {count ? <span>{String(count)}</span> : null}
    </button>
  );
}

function styleEdges(
  edges: readonly Edge<ViewerEdgeData>[],
  selectedId: string | undefined,
  tab: WorkspaceTab,
): Edge<ViewerEdgeData>[] {
  return edges.map((edge) => {
    const outgoing = selectedId === edge.source;
    const incoming = selectedId === edge.target;
    const related = outgoing || incoming;
    const statusStroke = edge.data?.violation
      ? 'var(--danger)'
      : edge.data?.change === 'added'
        ? 'var(--positive)'
        : edge.data?.change === 'removed'
          ? 'var(--danger)'
          : edge.data?.impact === 'direct'
            ? 'var(--amber)'
            : edge.data?.impact === 'transitive'
              ? 'var(--violet)'
              : 'var(--edge)';
    const emphasizedByTab =
      edge.data?.violation === true ||
      edge.data?.change !== undefined ||
      edge.data?.impact !== undefined;
    return {
      ...edge,
      animated: (selectedId !== undefined && related) || edge.data?.change === 'added',
      ...(selectedId && related ? { label: edge.data?.relationship ?? '' } : {}),
      ...(outgoing
        ? { className: 'edge-outgoing' }
        : incoming
          ? { className: 'edge-incoming' }
          : {}),
      style: {
        stroke: outgoing ? 'var(--accent)' : incoming ? 'var(--violet)' : statusStroke,
        strokeWidth: related || emphasizedByTab ? 2.2 : 1.3,
        opacity: selectedId
          ? related
            ? 1
            : 0.08
          : tab === 'current' || emphasizedByTab
            ? 0.78
            : 0.12,
        ...(edge.data?.change === 'removed' ? { strokeDasharray: '5 4' } : {}),
      },
      labelStyle: { fill: 'var(--text-muted)', fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: 'var(--surface-raised)', fillOpacity: 0.94 },
    };
  });
}

function minimapColor(category: unknown): string {
  if (category === 'module') return '#6d7dff';
  if (category === 'controller') return '#38bdf8';
  if (category === 'event') return '#f59e0b';
  return '#5ee1b3';
}

function StatusScreen({
  title,
  detail,
  error = false,
}: {
  readonly title: string;
  readonly detail: string;
  readonly error?: boolean;
}): React.JSX.Element {
  return (
    <main className="status-screen" data-error={error} aria-live={error ? 'assertive' : 'polite'}>
      <span className="brand-mark">
        <img src="/archrift-logo.png" alt="" />
      </span>
      <h1>{title}</h1>
      <p>{detail}</p>
      {!error ? <span className="loading-line" /> : null}
    </main>
  );
}
