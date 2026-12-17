import {
  BuilderConversations,
  BuilderFactsReader,
  WorkflowActionCatalogue,
  WorkflowBuilder,
  WorkflowDrawings,
} from '@application/workflow';
import type {
  BuilderFailure,
  BuilderFileReading,
  BuilderModel,
  BuilderNote,
  BuilderSessionOpening,
  BuilderSessions,
  Conversation,
  OpenConversation,
  WorkflowTrailEntry,
} from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { WorkflowNotFoundError } from '@domain/workflow';
import { FixedClock } from '../fakes/fixed-clock';
import { SequentialIds } from '../fakes/sequential-ids';
import { graphInstallation, graphTools } from './graph-tools';

/** Who owns the workflows `W1` and `W2` of the harness. */
export const OWNER = 'auth|owner';

/** A session that records what it was sent, and refuses when told to. */
export class FakeSessions implements BuilderSessions {
  readonly opened: BuilderSessionOpening[] = [];
  readonly prompts: string[] = [];
  readonly gestures: string[] = [];
  refuseOpen: Error | null = null;
  refusePrompt: Error | null = null;
  refuseClose: Error | null = null;

  open(opening: BuilderSessionOpening) {
    if (this.refuseOpen !== null) {
      return Promise.reject(this.refuseOpen);
    }
    this.opened.push(opening);
    return Promise.resolve({ sessionId: `s${String(this.opened.length)}` });
  }

  prompt(_sessionId: string, _userId: string, text: string) {
    if (this.refusePrompt !== null) {
      return Promise.reject(this.refusePrompt);
    }
    this.prompts.push(text);
    return Promise.resolve();
  }

  interrupt(sessionId: string) {
    this.gestures.push(`interrupt ${sessionId}`);
    return Promise.resolve();
  }

  close(sessionId: string) {
    this.gestures.push(`close ${sessionId}`);
    return this.refuseClose === null ? Promise.resolve() : Promise.reject(this.refuseClose);
  }
}

/** The conversations of the assistant over fakes: what they sent, wrote and said. */
export function builderHarness() {
  const state = {
    models: [{ value: 'big', displayName: 'Big' }] as readonly BuilderModel[] | null,
    failure: null as BuilderFailure | Error | null,
    files: new Map<string, BuilderFileReading>(),
  };
  const sessions = new FakeSessions();
  const trail: WorkflowTrailEntry[] = [];
  const moves: string[] = [];
  const ignored: string[] = [];
  const notes: BuilderNote[] = [];
  const conversations = new BuilderConversations();
  const shapes = graphInstallation(['session.start', 'notify']);
  const { validator, graphs } = graphTools({ shapes });
  const models = {
    listed: [] as (string | null)[],
    list: (_user: string, _workspace: string, engine: string | null = null) => {
      models.listed.push(engine);
      return Promise.resolve(state.models);
    },
  };
  const schema = new AjvWorkflowSchema();
  const names: Readonly<Record<string, string>> = { W1: 'Review', W2: 'Other' };
  const builder = new WorkflowBuilder(
    {
      read: async (workflowId, userId) => {
        await Promise.resolve();
        const name = names[workflowId];
        if (name === undefined || userId !== OWNER) {
          throw new WorkflowNotFoundError(workflowId);
        }
        return { name };
      },
    },
    sessions,
    models,
    new BuilderFactsReader(schema, new WorkflowActionCatalogue(schema, shapes), models),
    validator,
    new WorkflowDrawings(validator, graphs),
    conversations,
    { record: (entry) => Promise.resolve(void trail.push(entry)) },
    {
      changed: (conversation, from) =>
        moves.push(`${from}>${conversation.state}:${String(conversation.round)}`),
      ignored: (_, gesture) => ignored.push(gesture),
      noted: (_, note) => notes.push(note),
    },
    new SequentialIds('C'),
    new FixedClock(new Date('2026-12-14T10:00:00Z')),
    {
      read: () =>
        state.failure === null || state.failure instanceof Error
          ? Promise.reject(state.failure ?? new Error('no run in this test'))
          : Promise.resolve(state.failure),
    },
    {
      read: (_user, _workspace, path) =>
        Promise.resolve(state.files.get(path) ?? { kind: 'refused', refusal: 'missing' }),
    },
  );
  const open = (overrides: Partial<OpenConversation> = {}) =>
    builder.open({
      userId: OWNER,
      workflowId: 'W1',
      workspace: '/home/someone/app',
      model: null,
      locale: 'pt-BR',
      ...overrides,
    });
  /** The turn in course of [conversation] ends with [structured]. */
  const answer = (
    conversation: Conversation,
    structured: Record<string, unknown> | null,
    extra = {},
  ) =>
    builder.turnEnded({
      sessionId: conversation.sessionId,
      outcome: 'completed',
      structured,
      outputInvalid: false,
      ...extra,
    });
  return { state, sessions, trail, moves, ignored, notes, conversations, builder, open, answer };
}

export type BuilderHarness = ReturnType<typeof builderHarness>;
