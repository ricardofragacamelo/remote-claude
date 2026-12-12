import { describe, expect, it } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { EmitterSessionFacts } from '@adapter/outbound/session/emitter-session.facts';
import { PermissionFactsListener } from '@adapter/outbound/session/permission-facts.listener';
import { SessionRegistry } from '@application/session';
import type { SessionFactDraft } from '@application/shared';
import {
  aConversation,
  aSession,
  RecordingHandle,
} from '../../../../support/builders/session.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const AT = new Date('2026-12-07T10:00:00.000Z');
const subject = {
  id: 's1',
  userId: 'u',
  workspace: '/w',
  engine: 'claude',
  conversation: null,
  origin: 'human' as const,
  workflowRunId: null,
  item: null,
  depth: 0,
};

describe('the facts of the sessions on the bus — plan 32, B-15', () => {
  it('stamps each with the id of its occurrence and emits it by its name', () => {
    const emitter = new EventEmitter2();
    const heard: unknown[] = [];
    emitter.on('session.started', (fact) => heard.push(fact));
    const facts = new EmitterSessionFacts(emitter, new RecordingLogger().logger);

    facts.publish({ name: 'session.started', at: AT, session: subject });
    facts.publish({ name: 'session.started', at: AT, session: subject });

    expect(heard).toHaveLength(2);
    expect(heard[0]).toMatchObject({
      name: 'session.started',
      session: subject,
      eventId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect((heard[0] as { eventId: string }).eventId).not.toBe(
      (heard[1] as { eventId: string }).eventId,
    );
  });

  it('never throws when a listener does, and logs it — S-68', () => {
    const emitter = new EventEmitter2();
    emitter.on('session.closed', () => {
      throw new Error('listener on fire');
    });
    const log = new RecordingLogger();
    const facts = new EmitterSessionFacts(emitter, log.logger);

    expect(() =>
      facts.publish({ name: 'session.closed', at: AT, session: subject, reason: 'completed' }),
    ).not.toThrow();
    expect(log.withOp('session.fact').some((entry) => entry.level === 'error')).toBe(true);
  });
});

describe('a question or a plan of a session, as its fact — plan 32, B-15', () => {
  function listener() {
    const registry = new SessionRegistry(10, new FixedClock(AT));
    const session = aSession();
    registry.add({ session, handle: new RecordingHandle(), conversation: aConversation() });
    const published: SessionFactDraft[] = [];
    const facts = new PermissionFactsListener(
      registry,
      { publish: (fact) => published.push(fact) },
      new FixedClock(AT),
    );
    return { facts, published, session };
  }

  const requested = (sessionId: unknown, interaction: unknown) =>
    ({ request: { id: 'r1', sessionId, interaction } }) as never;

  it('says a question asked and a plan proposed, with the session and the interaction', () => {
    const { facts, published, session } = listener();
    facts.onRequested(
      requested(session.id, { kind: 'question', questions: [{ header: 'Pacotes' }] }),
    );
    facts.onRequested(requested(session.id, { kind: 'plan', plan: 'faça' }));

    expect(published).toMatchObject([
      {
        name: 'session.questionAsked',
        requestId: 'r1',
        interaction: { questions: [{ header: 'Pacotes' }] },
        session: { id: session.id.value },
      },
      { name: 'session.planProposed', interaction: { plan: 'faça' } },
    ]);
  });

  it('says a question a workflow took, once — not again when it comes back — plan 35, S-57', () => {
    const { facts, published, session } = listener();
    const event = requested(session.id, { kind: 'question', questions: [{ header: 'Pacotes' }] });

    facts.onClaimed(event);
    facts.onRequested({ ...(event as object), handedOver: true } as never);

    expect(published).toMatchObject([{ name: 'session.questionAsked', requestId: 'r1' }]);
  });

  it('says nothing of a plain tool request, nor of a session no longer live', () => {
    const { facts, published } = listener();
    facts.onRequested(
      requested(aSession({ id: '01J0ABCDEFGHJKMNPQRSTVWXY0' }).id, { kind: 'question' }),
    );
    facts.onRequested(requested(aSession().id, null));

    expect(published).toEqual([]);
  });
});
