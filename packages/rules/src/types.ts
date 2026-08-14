import type { ArchitectureEdgeType, ArchitectureNodeType } from '@archrift/core';

export interface ArchitectureNodeSelector {
  readonly type?: ArchitectureNodeType;
  readonly name?: string;
  readonly module?: string;
}

export interface ArchitectureRule {
  readonly name: string;
  readonly from: ArchitectureNodeSelector;
  readonly disallow: ArchitectureNodeSelector;
  readonly relationships?: readonly ArchitectureEdgeType[];
  readonly severity: 'warning' | 'error';
  readonly blocking: boolean;
}

export interface ArchitectureRulesConfig {
  readonly rules: readonly ArchitectureRule[];
}
