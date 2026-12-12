import { EventEmitter2 } from '@nestjs/event-emitter';
import { describe, expect, it } from 'vitest';

import {
  EmitterPermissionEvents,
  PERMISSION_CLAIMED,
  PERMISSION_HANDED_OVER,
} from '@adapter/outbound/permission/emitter-permission.events';
import { RecordWorkflowAnswerFacts } from '@adapter/outbound/permission/workflow-answer-trail.listeners';
import { RecordAuditEventUseCase } from '@application/audit';
import type { AuditEventRepository } from '@application/audit';
import { PermissionRequest } from '@domain/permission';
import type { AuditEvent } from '@domain/audit';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  PERMISSION_SESSION,
} from '../../../../support/builders/permission.builder';
import { claudeTool } from '../../../../support/builders/tool.builder';
import { ANSWERER } from '../../../../support/fakes/fake-question-responder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingAuditEvents } from '../../../../support/fakes/recording-audit-events';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';

const SECRET_QUESTION = 'Which secret token should I paste into the config?';

/** A question with a text that must never leave the request. */
function aQuestion(): PermissionRequest {
  const input = {
    questions: [
      {
        question: SECRET_QUESTION,
        header: 'Token',
        multiSelect: false,
        options: [
          { label: 'tok-A', description: '' },
          { label: 'tok-B', description: '' },
        ],
      },
    ],
  };
  const tool = claudeTool('AskUserQuestion', input);
  return PermissionRequest.open({
    id: 'request-1',
    sessionId: PERMISSION_SESSION,
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: 'toolu-1',
    toolName: 'AskUserQuestion',
    input,
    tool,
    interaction: tool.interaction ?? null,
    riskHint: 'read',
    requestedAt: PERMISSION_NOW,
    expiresAt: new Date(PERMISSION_NOW.getTime() + 60_000),
  });
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('the edges of a workflow answer — plan 35, B-08', () => {
  it('logs the claim and the hand-over with ids, kind and reason — never the question — S-40', () => {
    const emitter = new EventEmitter2();
    const log = new RecordingLogger();
    const seen: string[] = [];
    emitter.on(PERMISSION_CLAIMED, () => seen.push('claimed'));
    emitter.on(PERMISSION_HANDED_OVER, () => seen.push('handedOver'));
    const events = new EmitterPermissionEvents(emitter, log.logger);
    const request = aQuestion();
    request.claim(ANSWERER, PERMISSION_NOW, 1);

    events.claimed({ request });
    request.handOver(
      'lowConfidence',
      {
        answers: [{ questionId: 'q1', selected: ['tok-A'], other: null }],
        why: 'because tok-A is the secret',
        confidence: 'low',
      },
      PERMISSION_NOW,
    );
    events.handedOver({ request, reason: 'lowConfidence' });

    expect(seen).toEqual(['claimed', 'handedOver']);
    expect(log.lines.filter((line) => line.level === 'debug')).toEqual([
      expect.objectContaining({ op: 'permission.claim', requestId: 'request-1', kind: 'question' }),
      expect.objectContaining({
        op: 'permission.handOver',
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommended: true,
      }),
    ]);
    const written = JSON.stringify(log.lines);
    expect(written).not.toContain(SECRET_QUESTION);
    expect(written).not.toContain('tok-A');
  });

  it('writes the claim, the answer and the hand-over to the trail as facts — S-39', async () => {
    const trail = new RecordingAuditEvents();
    const log = new RecordingLogger();
    const facts = new RecordWorkflowAnswerFacts(
      new RecordAuditEventUseCase(trail, new SequentialIds()),
      log.logger,
      new FixedClock(PERMISSION_NOW),
    );
    const claimed = aQuestion();
    claimed.claim(ANSWERER, PERMISSION_NOW, 1);
    facts.onClaimed({ request: claimed });
    claimed.resolve({
      decision: 'allow',
      reason: null,
      scope: 'once',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: null,
      auto: true,
      via: 'workflow',
      answeredBy: ANSWERER,
      answers: [{ questionId: 'q1', selected: ['tok-A'], other: null }],
      at: PERMISSION_NOW,
    });
    facts.onResolved({ request: claimed });

    const back = aQuestion();
    back.claim(ANSWERER, PERMISSION_NOW, 1);
    back.handOver('unsure', null, PERMISSION_NOW);
    facts.onHandedOver({ request: back, reason: 'unsure' });

    const person = aQuestion();
    person.resolve(PermissionRequest.expiry(PERMISSION_NOW));
    facts.onResolved({ request: person });
    await flush();

    const recorded = trail.appended as readonly AuditEvent[];
    expect(recorded.map((event) => event.kind)).toEqual([
      'permission.workflowClaimed',
      'permission.workflowAnswered',
      'permission.handedOver',
    ]);
    expect(recorded[1]?.details).toMatchObject({
      workflowName: 'deps',
      runId: 'run-1',
      step: 'answer',
      decision: 'allow',
    });
    expect(recorded[2]?.details).toMatchObject({ reason: 'unsure', recommended: false });
    expect(JSON.stringify(recorded)).not.toContain('tok-A');
  });

  it('writes nothing of a request nobody took, and names a request with no question by its kind', async () => {
    const trail = new RecordingAuditEvents();
    const facts = new RecordWorkflowAnswerFacts(
      new RecordAuditEventUseCase(trail, new SequentialIds()),
      new RecordingLogger().logger,
      new FixedClock(PERMISSION_NOW),
    );
    facts.onClaimed({ request: aQuestion() });
    const tool = PermissionRequest.open({
      id: 'request-2',
      sessionId: PERMISSION_SESSION,
      userId: PERMISSION_OWNER,
      projectPath: null,
      toolUseId: 'toolu-2',
      toolName: 'Bash',
      input: { command: 'ls' },
      tool: claudeTool('Bash', { command: 'ls' }),
      riskHint: 'read',
      requestedAt: PERMISSION_NOW,
      expiresAt: PERMISSION_NOW,
    });
    facts.onHandedOver({ request: tool, reason: 'failed' });
    await flush();

    expect(trail.appended).toHaveLength(1);
    expect(trail.appended[0]).toMatchObject({
      kind: 'permission.handedOver',
      subjectLabel: 'shell',
      details: { kind: null, reason: 'failed' },
    });
  });

  it('says so, loudly, when the trail refuses a fact', async () => {
    const broken: AuditEventRepository = {
      append: () => Promise.reject(new Error('database down')),
    } as unknown as AuditEventRepository;
    const log = new RecordingLogger();
    const facts = new RecordWorkflowAnswerFacts(
      new RecordAuditEventUseCase(broken, new SequentialIds()),
      log.logger,
      new FixedClock(PERMISSION_NOW),
    );
    const request = aQuestion();
    request.claim(ANSWERER, PERMISSION_NOW, 1);

    facts.onClaimed({ request });
    await flush();

    expect(log.lines.map((line) => line.msg)).toContain(
      'a fact of a workflow answer could not be written to the trail',
    );
  });
});
