/**
 * Public surface of the `workflow-flow` feature (plan 36, B-09; ADR-029): the drawing of a workflow's
 * flow — the editor draws it without a state, the panel of a run with one. The canvas itself (React
 * Flow) is a chunk of its own, reached through {@link FlowCanvas}; nothing here loads it eagerly.
 */
export { FlowCanvas } from './components/FlowCanvas';
export { FlowStepList } from './components/FlowStepList';
export type { FlowStepListProps } from './components/FlowStepList';
export { FlowLegend } from './components/FlowLegend';
export type { FlowLegendProps } from './components/FlowLegend';
export { setCanvasLoader } from './lib/canvas-loader';
export type { CanvasComponent, CanvasLoader } from './lib/canvas-loader';
export { closedGroups, wholeGraph } from './lib/flow-graph';
export type { DrawnState, NodeState } from './lib/flow-graph';
export {
  CATEGORY_LOOKS,
  KIND_LOOKS,
  MARK_LOOKS,
  STATE_LOOKS,
  categoryOf,
  nodeName,
} from './lib/flow-words';
export type { StepCategory } from './lib/flow-words';
export { plainText, searchSteps } from './lib/flow-search';
export { ACTION_DRAG } from './types/flow';
export type {
  CanvasEditing,
  ChangeMark,
  FailureBand,
  FailureMark,
  InsertAt,
  Move,
  NodeMenuItem,
  WorkflowGraphViewProps,
} from './types/flow';
export { RUN_GRAPH_SETTLE_MS, runGraphKeys, useRunGraph } from './hooks/useRunGraph';
