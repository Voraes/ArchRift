import { ArchitectureGraphIndex, type ArchitectureGraph } from '@archrift/core';
import { ArrowDownLeft, ArrowUpRight, FileCode2, GitFork, X } from 'lucide-react';

interface DetailsPanelProps {
  readonly graph: ArchitectureGraph;
  readonly nodeId: string;
  readonly onClose: () => void;
  readonly onSelect: (id: string) => void;
}

export function DetailsPanel({
  graph,
  nodeId,
  onClose,
  onSelect,
}: DetailsPanelProps): React.JSX.Element | null {
  const index = new ArchitectureGraphIndex(graph);
  const node = index.node(nodeId);
  if (!node) return null;
  const metrics = index.metrics(nodeId);
  const incoming = index.directDependents(nodeId);
  const outgoing = index.directDependencies(nodeId);
  const endpoints = graph.endpoints.filter((endpoint) => endpoint.controller === nodeId);

  return (
    <aside className="details-panel" aria-label={`${node.name} details`}>
      <header className="details-header">
        <span className={`type-mark type-mark--${node.type}`} />
        <div>
          <span className="eyebrow">{node.type.replace('-', ' ')}</span>
          <h2>{node.name}</h2>
        </div>
        <button className="icon-button close-button" onClick={onClose} aria-label="Close details">
          <X size={17} />
        </button>
      </header>

      <div className="metric-grid">
        <Metric label="Incoming" value={metrics.incomingDependencies} />
        <Metric label="Outgoing" value={metrics.outgoingDependencies} />
        <Metric label="Dependents" value={metrics.transitiveDependents} />
        <Metric label="Depth" value={metrics.graphDepth} />
      </div>

      {node.module ? (
        <section className="detail-section">
          <span className="detail-label">Module</span>
          <p>{node.module}</p>
        </section>
      ) : null}

      {node.source ? (
        <section className="detail-section">
          <span className="detail-label">Source</span>
          <div className="source-location">
            <FileCode2 size={14} />
            <code>
              {node.source.file}:{String(node.source.line)}
            </code>
          </div>
        </section>
      ) : null}

      {endpoints.length > 0 ? (
        <section className="detail-section">
          <span className="detail-label">HTTP endpoints</span>
          <div className="endpoint-list">
            {endpoints.map((endpoint) => (
              <div key={endpoint.id}>
                <b>{endpoint.method}</b>
                <code>{endpoint.path}</code>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <DependencyList
        title="Incoming dependencies"
        icon={<ArrowDownLeft size={14} />}
        nodes={incoming}
        onSelect={onSelect}
        empty="No components depend directly on this node."
      />
      <DependencyList
        title="Outgoing dependencies"
        icon={<ArrowUpRight size={14} />}
        nodes={outgoing}
        onSelect={onSelect}
        empty="This node has no direct dependencies."
      />

      {metrics.inCycle ? (
        <div className="cycle-warning">
          <GitFork size={15} />
          This component participates in a dependency cycle.
        </div>
      ) : null}
    </aside>
  );
}

function Metric({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number;
}): React.JSX.Element {
  return (
    <div className="metric">
      <strong>{String(value)}</strong>
      <span>{label}</span>
    </div>
  );
}

function DependencyList({
  title,
  icon,
  nodes,
  onSelect,
  empty,
}: {
  readonly title: string;
  readonly icon: React.ReactNode;
  readonly nodes: readonly { readonly id: string; readonly name: string; readonly type: string }[];
  readonly onSelect: (id: string) => void;
  readonly empty: string;
}): React.JSX.Element {
  return (
    <section className="detail-section dependency-section">
      <span className="detail-label detail-label--icon">
        {icon}
        {title}
      </span>
      {nodes.length > 0 ? (
        <div className="dependency-list">
          {nodes.map((node) => (
            <button key={node.id} onClick={() => onSelect(node.id)}>
              <span>{node.name}</span>
              <small>{node.type}</small>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty-copy">{empty}</p>
      )}
    </section>
  );
}
