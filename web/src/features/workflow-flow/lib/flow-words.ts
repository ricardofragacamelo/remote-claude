import {
  Bell,
  Bot,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleSlash,
  CircleX,
  Flag,
  Hand,
  Hourglass,
  Layers,
  ListChecks,
  MessageSquareReply,
  OctagonX,
  Play,
  Square,
  UserRound,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkflowGraphEdge, WorkflowGraphNode } from '@remote-claude/contracts';

import type { NodeState } from './flow-graph';

/** A kind of node the contract knows — what a node is drawn as (plan 36, B-09). */
export type NodeKind = WorkflowGraphNode['kind'];

/** A kind of edge. */
export type EdgeKind = WorkflowGraphEdge['kind'];

/** How a kind of node is drawn: its icon, its shape and the key of its name — named in full for the check. */
export interface KindLook {
  readonly icon: LucideIcon;
  readonly shape: 'pill' | 'box' | 'diamond' | 'round' | 'frame' | 'ghost';
  readonly key: string;
}

export const KIND_LOOKS: Readonly<Record<NodeKind, KindLook>> = {
  trigger: { icon: Play, shape: 'pill', key: 'workflowFlow.kind.trigger' },
  session: { icon: Bot, shape: 'box', key: 'workflowFlow.kind.session' },
  human: { icon: UserRound, shape: 'diamond', key: 'workflowFlow.kind.human' },
  notify: { icon: Bell, shape: 'box', key: 'workflowFlow.kind.notify' },
  wait: { icon: Hourglass, shape: 'box', key: 'workflowFlow.kind.wait' },
  check: { icon: ListChecks, shape: 'box', key: 'workflowFlow.kind.check' },
  run: { icon: Workflow, shape: 'box', key: 'workflowFlow.kind.run' },
  answer: { icon: MessageSquareReply, shape: 'box', key: 'workflowFlow.kind.answer' },
  group: { icon: Layers, shape: 'frame', key: 'workflowFlow.kind.group' },
  end: { icon: Flag, shape: 'round', key: 'workflowFlow.kind.end' },
  fail: { icon: OctagonX, shape: 'round', key: 'workflowFlow.kind.fail' },
  missing: { icon: CircleDashed, shape: 'ghost', key: 'workflowFlow.kind.missing' },
  step: { icon: Square, shape: 'box', key: 'workflowFlow.kind.step' },
};

/** How a state is drawn: colour, icon and text, always the three (D-15). */
export interface StateLook {
  readonly icon: LucideIcon;
  /** Semantic tokens of the UI system — never a literal colour. */
  readonly tone: string;
  readonly key: string;
}

export const STATE_LOOKS: Readonly<Record<NodeState, StateLook>> = {
  done: { icon: CircleCheck, tone: 'border-success text-success', key: 'workflowFlow.state.done' },
  running: {
    icon: CircleDot,
    tone: 'border-primary text-primary',
    key: 'workflowFlow.state.running',
  },
  waiting: { icon: Hand, tone: 'border-warning text-warning', key: 'workflowFlow.state.waiting' },
  failed: {
    icon: CircleX,
    tone: 'border-destructive text-destructive',
    key: 'workflowFlow.state.failed',
  },
  skipped: {
    icon: CircleSlash,
    tone: 'border-muted-foreground text-muted-foreground',
    key: 'workflowFlow.state.skipped',
  },
  notRun: {
    icon: CircleDashed,
    tone: 'border-border text-muted-foreground',
    key: 'workflowFlow.state.notRun',
  },
};

/** The words of each kind of edge, for its label and the legend. */
export const EDGE_KEYS: Readonly<Record<EdgeKind, string>> = {
  next: 'workflowFlow.edge.next',
  branch: 'workflowFlow.edge.branch',
  else: 'workflowFlow.edge.else',
  loopBack: 'workflowFlow.edge.loopBack',
  error: 'workflowFlow.edge.error',
  exhausted: 'workflowFlow.edge.exhausted',
};

/** The name of a node: the step's, or the word of its kind for a reserved one. */
export function nodeName(node: WorkflowGraphNode, kindWord: string): string {
  return node.name === '' ? kindWord : node.name;
}
