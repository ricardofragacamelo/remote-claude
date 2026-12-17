import { CircleHelp, ListChecks, ShieldAlert, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkflowBuilderTurnRequest } from '@remote-claude/contracts';

/** The longest request — what the route takes (plan 38, S-04). */
export const PROMPT_MAX = 4000;

/** What a request wants of the assistant (plan 41, D-01). */
export type AskIntent = NonNullable<WorkflowBuilderTurnRequest['intent']>;

/** A request of the person: its words, what it wants, the step it is about, the files it mentions. */
export interface Ask {
  readonly prompt: string;
  readonly intent?: AskIntent;
  readonly focus?: string | null;
  readonly attachments?: readonly string[];
}

/** A request made ready (plan 41, D-08): its button and its words, by their keys — in full for the check. */
export interface QuickAsk {
  readonly id: 'explain' | 'tests' | 'failures' | 'review';
  readonly intent: AskIntent;
  readonly icon: LucideIcon;
  readonly labelKey: string;
  /** What the request does, in a line under its name. */
  readonly helpKey: string;
  /** What the request says in the conversation, and to the agent. */
  readonly promptKey: string;
}

/** The four requests, in the order of their buttons. */
export const QUICK_ASKS: readonly QuickAsk[] = [
  {
    id: 'explain',
    intent: 'explain',
    icon: CircleHelp,
    labelKey: 'workflowEditor.ask.explain',
    helpKey: 'workflowEditor.ask.explainHelp',
    promptKey: 'workflowEditor.ask.explainPrompt',
  },
  {
    id: 'tests',
    intent: 'build',
    icon: ListChecks,
    labelKey: 'workflowEditor.ask.tests',
    helpKey: 'workflowEditor.ask.testsHelp',
    promptKey: 'workflowEditor.ask.testsPrompt',
  },
  {
    id: 'failures',
    intent: 'build',
    icon: Wrench,
    labelKey: 'workflowEditor.ask.failures',
    helpKey: 'workflowEditor.ask.failuresHelp',
    promptKey: 'workflowEditor.ask.failuresPrompt',
  },
  {
    id: 'review',
    intent: 'review',
    icon: ShieldAlert,
    labelKey: 'workflowEditor.ask.review',
    helpKey: 'workflowEditor.ask.reviewHelp',
    promptKey: 'workflowEditor.ask.reviewPrompt',
  },
];

/** The body of a turn: the request and the text — what is not said is left out, for an older server. */
export function turnOf(ask: Ask, yaml: string): WorkflowBuilderTurnRequest {
  const { prompt, intent, focus, attachments } = ask;
  return {
    prompt,
    yaml,
    ...(intent === undefined ? {} : { intent }),
    ...(focus === undefined || focus === null ? {} : { focus }),
    ...(attachments === undefined || attachments.length === 0
      ? {}
      : { attachments: [...attachments] }),
  };
}
