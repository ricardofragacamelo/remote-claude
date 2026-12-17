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
  Minus,
  Pencil,
  Play,
  Plus,
  Square,
  UserRound,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkflowGraphEdge, WorkflowGraphNode } from '@remote-claude/contracts';

import type { ChangeMark } from '../types/flow';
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

/**
 * The category a step belongs to (plan 39, D-09): its colour — a token of the UI system — on the
 * stripe and the icon of the node, and the group of the palette it is offered in.
 */
export type StepCategory = 'agent' | 'human' | 'control' | 'notify' | 'end' | 'fail';

/** The classes of each category: the stripe, the tinted tile of the icon, and the icon. */
export const CATEGORY_LOOKS: Readonly<
  Record<StepCategory, { readonly stripe: string; readonly tile: string; readonly key: string }>
> = {
  agent: {
    stripe: 'border-l-flow-agent',
    tile: 'bg-flow-agent/15 text-flow-agent',
    key: 'workflowFlow.category.agent',
  },
  human: {
    stripe: 'border-l-flow-human',
    tile: 'bg-flow-human/15 text-flow-human',
    key: 'workflowFlow.category.human',
  },
  control: {
    stripe: 'border-l-flow-control',
    tile: 'bg-flow-control/15 text-flow-control',
    key: 'workflowFlow.category.control',
  },
  notify: {
    stripe: 'border-l-flow-notify',
    tile: 'bg-flow-notify/15 text-flow-notify',
    key: 'workflowFlow.category.notify',
  },
  end: {
    stripe: 'border-l-flow-end',
    tile: 'bg-flow-end/15 text-flow-end',
    key: 'workflowFlow.category.end',
  },
  fail: {
    stripe: 'border-l-flow-fail',
    tile: 'bg-flow-fail/15 text-flow-fail',
    key: 'workflowFlow.category.fail',
  },
};

/** The category of each kind of node — what a kind this build does not know falls to: control. */
const CATEGORIES: Readonly<Partial<Record<string, StepCategory>>> = {
  trigger: 'agent',
  session: 'agent',
  answer: 'agent',
  human: 'human',
  notify: 'notify',
  end: 'end',
  fail: 'fail',
  missing: 'fail',
};

/** The category of a node of [kind]. */
export function categoryOf(kind: string): StepCategory {
  return CATEGORIES[kind] ?? 'control';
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

/** How a step of a comparison is drawn (plan 41, D-07): colour, icon and word, always the three. */
export const MARK_LOOKS: Readonly<Record<ChangeMark, StateLook>> = {
  added: { icon: Plus, tone: 'border-success text-success', key: 'workflowFlow.mark.added' },
  removed: {
    icon: Minus,
    tone: 'border-destructive border-dashed text-destructive',
    key: 'workflowFlow.mark.removed',
  },
  changed: { icon: Pencil, tone: 'border-warning text-warning', key: 'workflowFlow.mark.changed' },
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
