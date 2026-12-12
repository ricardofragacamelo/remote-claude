import { describe, expect, it } from 'vitest';

import { InterruptResponderOnHandOver } from '@adapter/outbound/workflow/responder-deadline.listener';
import { Responders } from '@application/workflow';
import { PermissionRequest } from '@domain/permission';
import { SessionId } from '@domain/session';
import { PERMISSION_NOW, PERMISSION_OWNER } from '../../../../support/builders/permission.builder';
import { SESSION_ID } from '../../../../support/builders/session.builder';
import { claudeTool } from '../../../../support/builders/tool.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { FakeWorkflowSessions } from '../../../../support/workflow/actions-harness';

function aRequest(id: string): PermissionRequest {
  return PermissionRequest.open({
    id,
    sessionId: SessionId.create(SESSION_ID),
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: null,
    toolName: 'Bash',
    input: { command: 'ls' },
    tool: claudeTool('Bash', { command: 'ls' }),
    riskHint: 'read',
    requestedAt: PERMISSION_NOW,
    expiresAt: PERMISSION_NOW,
  });
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('the responder of a request handed back by its deadline — plan 35, S-82', () => {
  it('is interrupted, and a request no responder answers interrupts nothing', async () => {
    const responders = new Responders(2);
    responders.reserve();
    responders.opened('responder-session', 'req-1');
    const sessions = new FakeWorkflowSessions();
    const listener = new InterruptResponderOnHandOver(
      responders,
      sessions,
      new RecordingLogger().logger,
    );

    listener.handle({ request: aRequest('req-1'), reason: 'timeout' });
    listener.handle({ request: aRequest('req-2'), reason: 'timeout' });

    expect(sessions.interrupted).toEqual(['responder-session']);
  });

  it('says so, and throws nothing, when the interruption fails', async () => {
    const responders = new Responders(2);
    responders.reserve();
    responders.opened('responder-session', 'req-1');
    const sessions = new FakeWorkflowSessions();
    sessions.interrupt = () => Promise.reject(new Error('gone'));
    const log = new RecordingLogger();

    new InterruptResponderOnHandOver(responders, sessions, log.logger).handle({
      request: aRequest('req-1'),
      reason: 'timeout',
    });
    await flush();

    expect(log.lines.map((line) => line.msg)).toContain(
      'the responder of a request handed back could not be interrupted',
    );
  });
});
