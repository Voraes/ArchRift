import type { ArchitectureGraph, ArchitectureWorkspaceData, ImpactAnalysis } from '@archrift/core';
import { AlertTriangle, ArrowRight, GitCompareArrows, Radar } from 'lucide-react';

export type WorkspaceTab = 'current' | 'changes' | 'impact' | 'violations';

interface AnalysisPanelProps {
  readonly tab: Exclude<WorkspaceTab, 'current'>;
  readonly data: ArchitectureWorkspaceData;
  readonly selectedImpact: string | undefined;
  readonly onSelectImpact: (id: string) => void;
  readonly onSelectNode: (id: string) => void;
}

export function AnalysisPanel({
  tab,
  data,
  selectedImpact,
  onSelectImpact,
  onSelectNode,
}: AnalysisPanelProps): React.JSX.Element {
  if (tab === 'changes') return <ChangesPanel data={data} />;
  if (tab === 'impact') {
    return (
      <ImpactPanel
        graph={data.graph}
        impacts={data.impacts}
        selected={selectedImpact}
        onSelect={onSelectImpact}
      />
    );
  }
  return <ViolationsPanel data={data} onSelectNode={onSelectNode} />;
}

function ChangesPanel({ data }: { readonly data: ArchitectureWorkspaceData }): React.JSX.Element {
  const diff = data.diff;
  if (!diff) {
    return (
      <PanelEmpty
        icon={<GitCompareArrows size={18} />}
        title="No baseline loaded"
        detail="Create a snapshot, then inspect the project again to see architecture changes."
      />
    );
  }
  return (
    <aside className="analysis-panel">
      <PanelHeader icon={<GitCompareArrows size={15} />} title="Architecture changes" />
      <div className="change-summary-grid">
        <SummaryMetric
          label="Nodes"
          added={diff.summary.addedNodes}
          removed={diff.summary.removedNodes}
        />
        <SummaryMetric
          label="Edges"
          added={diff.summary.addedEdges}
          removed={diff.summary.removedEdges}
        />
        <SummaryMetric
          label="Endpoints"
          added={diff.summary.addedEndpoints}
          removed={diff.summary.removedEndpoints}
        />
        <SummaryMetric
          label="Events"
          added={diff.summary.addedEvents}
          removed={diff.summary.removedEvents}
        />
      </div>
      <ChangeList
        title="Added dependencies"
        tone="added"
        values={diff.edges.added.map((edge) => edgeLabel(data.graph, edge.source, edge.target))}
      />
      <ChangeList
        title="Removed dependencies"
        tone="removed"
        values={diff.edges.removed.map((edge) =>
          edgeLabel(data.baseline ?? data.graph, edge.source, edge.target),
        )}
      />
      <div className="analysis-legend">
        <span>
          <i className="legend-added" /> Added
        </span>
        <span>
          <i className="legend-removed" /> Removed
        </span>
        <span>
          <i className="legend-affected" /> Affected
        </span>
      </div>
    </aside>
  );
}

function ImpactPanel({
  graph,
  impacts,
  selected,
  onSelect,
}: {
  readonly graph: ArchitectureGraph;
  readonly impacts: readonly ImpactAnalysis[];
  readonly selected: string | undefined;
  readonly onSelect: (id: string) => void;
}): React.JSX.Element {
  if (impacts.length === 0) {
    return (
      <PanelEmpty
        icon={<Radar size={18} />}
        title="No changed components"
        detail="Impact analysis appears when a baseline contains architecture changes."
      />
    );
  }
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
  const active = impacts.find((impact) => impact.subject === selected) ?? impacts[0];
  return (
    <aside className="analysis-panel">
      <PanelHeader icon={<Radar size={15} />} title="Dependency blast radius" />
      <p className="analysis-intro">
        Potential architectural impact based on reverse dependencies.
      </p>
      <div className="impact-list">
        {impacts.map((impact) => (
          <button
            key={impact.subject}
            className={impact.subject === active?.subject ? 'is-active' : ''}
            onClick={() => onSelect(impact.subject)}
            aria-pressed={impact.subject === active?.subject}
          >
            <span>{names.get(impact.subject) ?? impact.subject}</span>
            <b>{String(impact.totalAffected)}</b>
          </button>
        ))}
      </div>
      {active ? (
        <div className="impact-breakdown">
          <div>
            <strong>{String(active.directDependents.length)}</strong>
            <span>Direct</span>
          </div>
          <div>
            <strong>{String(active.transitiveDependents.length)}</strong>
            <span>Transitive</span>
          </div>
          <div>
            <strong>{String(active.affectedModules.length)}</strong>
            <span>Modules</span>
          </div>
        </div>
      ) : null}
      {active && active.affectedModules.length > 0 ? (
        <div className="module-list">
          <span>Potentially affected modules</span>
          {active.affectedModules.map((module) => (
            <code key={module}>{module}</code>
          ))}
        </div>
      ) : null}
      <div className="analysis-legend">
        <span>
          <i className="legend-subject" /> Changed
        </span>
        <span>
          <i className="legend-direct" /> Direct
        </span>
        <span>
          <i className="legend-transitive" /> Transitive
        </span>
      </div>
    </aside>
  );
}

function ViolationsPanel({
  data,
  onSelectNode,
}: {
  readonly data: ArchitectureWorkspaceData;
  readonly onSelectNode: (id: string) => void;
}): React.JSX.Element {
  if (!data.rulesEvaluated) {
    return (
      <PanelEmpty
        icon={<AlertTriangle size={18} />}
        title="No rules configured"
        detail="Add archrift.config.yml to enforce dependency boundaries."
      />
    );
  }
  if (data.violations.length === 0) {
    return (
      <PanelEmpty
        icon={<AlertTriangle size={18} />}
        title="Architecture rules passed"
        detail="No forbidden dependencies were found."
      />
    );
  }
  const names = new Map(data.graph.nodes.map((node) => [node.id, node.name]));
  return (
    <aside className="analysis-panel">
      <PanelHeader icon={<AlertTriangle size={15} />} title="Rule violations" />
      <div className="violation-list">
        {data.violations.map((violation) => (
          <button key={violation.id} onClick={() => onSelectNode(violation.source)}>
            <span className={`severity severity--${violation.severity}`}>{violation.severity}</span>
            <strong>{violation.rule}</strong>
            <span className="violation-path">
              {names.get(violation.source) ?? violation.source}
              <ArrowRight size={11} />
              {names.get(violation.target) ?? violation.target}
            </span>
            {violation.location ? (
              <code>
                {violation.location.file}:{String(violation.location.line)}
              </code>
            ) : null}
          </button>
        ))}
      </div>
    </aside>
  );
}

function PanelHeader({
  icon,
  title,
}: {
  readonly icon: React.ReactNode;
  readonly title: string;
}): React.JSX.Element {
  return (
    <header className="analysis-panel__header">
      {icon}
      <strong>{title}</strong>
    </header>
  );
}

function PanelEmpty({
  icon,
  title,
  detail,
}: {
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly detail: string;
}): React.JSX.Element {
  return (
    <aside className="analysis-panel analysis-panel--empty">
      {icon}
      <strong>{title}</strong>
      <p>{detail}</p>
    </aside>
  );
}

function SummaryMetric({
  label,
  added,
  removed,
}: {
  readonly label: string;
  readonly added: number;
  readonly removed: number;
}): React.JSX.Element {
  return (
    <div>
      <span>{label}</span>
      <strong className="positive">+{String(added)}</strong>
      <strong className="negative">−{String(removed)}</strong>
    </div>
  );
}

function ChangeList({
  title,
  tone,
  values,
}: {
  readonly title: string;
  readonly tone: 'added' | 'removed';
  readonly values: readonly string[];
}): React.JSX.Element | null {
  if (values.length === 0) return null;
  return (
    <section className="change-list">
      <span>{title}</span>
      {values.slice(0, 8).map((value) => (
        <code key={value} className={`is-${tone}`}>
          {value}
        </code>
      ))}
    </section>
  );
}

function edgeLabel(graph: ArchitectureGraph, source: string, target: string): string {
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
  return `${names.get(source) ?? source} → ${names.get(target) ?? target}`;
}
