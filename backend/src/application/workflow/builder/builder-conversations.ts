import { WorkflowBuilderNotFoundError } from '@domain/workflow';
import type { WorkflowBuilderEndedReason } from '@domain/workflow';
import type { LocatedIssue } from '../validate-workflow';
import type { WorkflowGraphView } from '../workflow-graphs';
import type { BuilderIntent } from './builder-context';
import type { BuilderFailure } from './builder-failures';
import type { BuilderFinding } from './builder-findings';

/** Where a conversation is (plan 38, B-10). */
export type ConversationState = 'idle' | 'thinking' | 'fixing' | 'ready' | 'ended';

/**
 * What a conversation is for (plan 41, D-01): to help with a workflow in the editor, to write one from
 * nothing, to review a version, or to explain a run that failed.
 */
export const BUILDER_PURPOSES = ['build', 'create', 'review', 'diagnose'] as const;
export type BuilderPurpose = (typeof BUILDER_PURPOSES)[number];

/** Why a turn failed, as a key the client translates (S-40, S-60). */
export interface TurnFailure {
  readonly code: string;
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The workflow the assistant proposed, after the loop (S-35, S-45). */
export interface BuilderProposal {
  readonly yaml: string;
  readonly valid: boolean;
  readonly errors: readonly LocatedIssue[];
  readonly rounds: number;
  readonly graph: WorkflowGraphView | null;
}

/** One request and what came of it. */
export interface BuilderTurn {
  readonly id: string;
  readonly prompt: string;
  /** What was asked, about which step, with which files — their paths only (plan 41, D-01, D-03). */
  readonly intent: BuilderIntent;
  readonly focus: string | null;
  readonly attachments: readonly string[];
  readonly at: Date;
  status: 'pending' | 'answered' | 'failed';
  reply: string | null;
  proposal: BuilderProposal | null;
  failure: TurnFailure | null;
  /** What a review found (plan 41, D-02); empty in every other turn. */
  findings: readonly BuilderFinding[];
  /** The prompts this turn sent to the session: the request, then one per round (plan 39, D-11). */
  sent: number;
}

/** A conversation, as the backend keeps it in memory (D-07). */
export interface Conversation {
  readonly id: string;
  readonly userId: string;
  readonly purpose: BuilderPurpose;
  /** `null` while a `create` conversation has no workflow yet (plan 41, D-06). */
  workflowId: string | null;
  /** The name of the workflow — what the trail labels its facts with. */
  workflowName: string | null;
  /** The run a `diagnose` explains, as it was when it opened (plan 41, D-05). */
  readonly failure: BuilderFailure | null;
  readonly sessionId: string;
  readonly workspace: string;
  /** The agent of its session — `null`, the installation's default — and its model and effort. */
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
  readonly locale: 'en' | 'pt-BR';
  state: ConversationState;
  round: number;
  endedReason: WorkflowBuilderEndedReason | null;
  readonly turns: BuilderTurn[];
  /** Whether the whole context went already (D-10). */
  contextSent: boolean;
  /** The text the last request carried — a later one carries it again only when it changed (S-26). */
  lastText: string | null;
  /** What that text says, read — what a description is compared with, and a finding's step is of. */
  lastRaw: Readonly<Record<string, unknown>> | null;
}

/** The most turns a conversation keeps; the oldest goes first (plan 38, D-20). */
export const MAX_TURNS = 100;

/**
 * The live conversations of the assistant, by id and by session (plan 38, B-08; D-07). In memory: a
 * restart forgets them, and a conversation of another person is not found (S-38, S-58).
 */
export class BuilderConversations {
  private readonly byId = new Map<string, Conversation>();
  private readonly bySession = new Map<string, string>();

  add(conversation: Conversation): void {
    this.byId.set(conversation.id, conversation);
    this.bySession.set(conversation.sessionId, conversation.id);
  }

  /** The conversation [id] of [userId]. @throws {WorkflowBuilderNotFoundError} absent, or another's */
  find(id: string, userId: string): Conversation {
    const found = this.byId.get(id);
    if (found === undefined || found.userId !== userId) {
      throw new WorkflowBuilderNotFoundError(id);
    }
    return found;
  }

  /** The conversation [id], whoever's — or `undefined`. */
  peek(id: string): Conversation | undefined {
    return this.byId.get(id);
  }

  /** The conversation of the session [sessionId], or `undefined`. */
  ofSession(sessionId: string): Conversation | undefined {
    const id = this.bySession.get(sessionId);
    return id === undefined ? undefined : this.byId.get(id);
  }

  remove(conversation: Conversation): void {
    this.byId.delete(conversation.id);
    this.bySession.delete(conversation.sessionId);
  }

  /** Adds [turn], dropping the oldest past {@link MAX_TURNS}. */
  push(conversation: Conversation, turn: BuilderTurn): void {
    conversation.turns.push(turn);
    if (conversation.turns.length > MAX_TURNS) {
      conversation.turns.splice(0, conversation.turns.length - MAX_TURNS);
    }
  }

  get size(): number {
    return this.byId.size;
  }
}
