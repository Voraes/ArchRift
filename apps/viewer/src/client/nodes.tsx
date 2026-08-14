import type { ComponentType } from 'react';
import {
  Boxes,
  Braces,
  Database,
  Globe2,
  HardDrive,
  Layers3,
  Radio,
  ServerCog,
  Workflow,
} from 'lucide-react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { ViewerNodeData } from './view-model.js';

const icons: Record<ViewerNodeData['category'], ComponentType<{ size?: number }>> = {
  module: Boxes,
  controller: Globe2,
  service: ServerCog,
  provider: Braces,
  repository: HardDrive,
  'external-service': Workflow,
  database: Database,
  event: Radio,
  queue: Layers3,
};

export function ArchitectureNode({ data, selected }: NodeProps): React.JSX.Element {
  const nodeData = data as ViewerNodeData;
  const Icon = icons[nodeData.category];
  return (
    <div
      className={`architecture-node architecture-node--${nodeData.category} ${selected ? 'is-selected' : ''} ${nodeData.inCycle ? 'is-cycle' : ''} ${nodeData.change ? `is-${nodeData.change}` : ''} ${nodeData.impact ? `is-impact-${nodeData.impact}` : ''} ${nodeData.violation ? 'is-violation' : ''}`}
    >
      <Handle type="target" position={Position.Left} className="node-handle" />
      <span className="node-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="node-copy">
        <strong>{nodeData.label}</strong>
        <small>{nodeData.category.replace('-', ' ')}</small>
      </span>
      {nodeData.inCycle ? <span className="cycle-dot" title="Part of a dependency cycle" /> : null}
      <Handle type="source" position={Position.Right} className="node-handle" />
    </div>
  );
}

export function ModuleNode({ data, selected }: NodeProps): React.JSX.Element {
  const nodeData = data as ViewerNodeData;
  return (
    <div
      className={`module-node ${selected ? 'is-selected' : ''} ${nodeData.change ? `is-${nodeData.change}` : ''} ${nodeData.impact ? `is-impact-${nodeData.impact}` : ''} ${nodeData.violation ? 'is-violation' : ''}`}
    >
      <Handle type="target" position={Position.Left} className="node-handle" />
      <span className="module-node__icon">
        <Boxes size={17} />
      </span>
      <span>
        <strong>{nodeData.label}</strong>
        <small>
          {String(nodeData.count ?? 0)} {(nodeData.count ?? 0) === 1 ? 'component' : 'components'}
        </small>
      </span>
      <Handle type="source" position={Position.Right} className="node-handle" />
    </div>
  );
}

export function ModuleGroup({ data, selected }: NodeProps): React.JSX.Element {
  const nodeData = data as ViewerNodeData;
  return (
    <div
      className={`module-group ${selected ? 'is-selected' : ''} ${nodeData.change ? `is-${nodeData.change}` : ''} ${nodeData.violation ? 'is-violation' : ''}`}
    >
      <Handle type="target" position={Position.Left} className="node-handle" />
      <div className="module-group__heading">
        <Boxes size={15} />
        <strong>{nodeData.label}</strong>
        <span>{String(nodeData.count ?? 0)}</span>
      </div>
      <Handle type="source" position={Position.Right} className="node-handle" />
    </div>
  );
}

export const nodeTypes = {
  architectureNode: ArchitectureNode,
  moduleNode: ModuleNode,
  moduleGroup: ModuleGroup,
};
