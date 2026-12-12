import { describe, expect, it } from 'vitest';

import { DeviceLocale } from '@domain/auth';
import { PushMessage } from '@domain/notification';
import type { PermissionReference, PushTarget } from '@domain/notification';

const target: PushTarget = {
  deviceId: 'dev_1',
  token: 'push-token-abcdef',
  locale: DeviceLocale.create('pt-BR'),
};

const reference: PermissionReference = {
  sessionId: 'ses-1',
  requestId: 'req-1',
  expiresAt: '2026-09-18T10:02:00.000Z',
};

describe('PushMessage', () => {
  describe('the question', () => {
    // S-20: this is what lets the tap open the right card.
    it('carries the session, the request and the deadline', () => {
      const message = PushMessage.permissionRequested(target, reference, { toolName: 'Bash' });

      expect(message.reference).toEqual(reference);
    });

    it('carries only the parameters it was given, and they are the tool name', () => {
      const message = PushMessage.permissionRequested(target, reference, { toolName: 'Bash' });

      expect(message.params).toEqual({ toolName: 'Bash' });
    });

    // S-19: the payload has no field an output could go in. There is no setter, no free-form
    // body, and the only way to build one is a factory that takes a closed reference.
    it('has no field for the content of a file or the output of a command', () => {
      const message = PushMessage.permissionRequested(target, reference, { toolName: 'Bash' });

      expect(Object.keys(message.reference ?? {})).toEqual(['sessionId', 'requestId', 'expiresAt']);
      expect(JSON.stringify(message.reference)).not.toContain('/');
    });

    it('is meant to be seen', () => {
      expect(PushMessage.permissionRequested(target, reference, {}).isSilent).toBe(false);
    });
  });

  describe('a question of the agent — plan 24, D-22', () => {
    it('opens the same card, and carries nothing of the question but the agent — S-52', () => {
      const message = PushMessage.questionAsked(target, reference, { agent: 'Claude' });

      expect(message).toMatchObject({
        kind: 'permissionRequested',
        subject: 'question',
        reference,
        params: { agent: 'Claude' },
        isSilent: false,
        tag: 'req-1',
      });
    });

    it('is a question a workflow handed back, with words of its own — plan 35, B-07', () => {
      expect(PushMessage.questionHandedOver(target, reference, { agent: 'Claude' })).toMatchObject({
        kind: 'permissionRequested',
        subject: 'handedOver',
        reference,
        isSilent: false,
      });
    });

    it('leaves a permission a permission', () => {
      expect(PushMessage.permissionRequested(target, reference, {}).subject).toBe('permission');
    });
  });

  describe('the withdrawal', () => {
    // A provider cannot take a notification back, so the withdrawal is a message of its own.
    it('is silent, and says nothing', () => {
      const message = PushMessage.permissionResolved(target, reference);

      expect(message.isSilent).toBe(true);
      expect(message.params).toEqual({});
    });

    it('names the same request, which is what it is withdrawing', () => {
      expect(PushMessage.permissionResolved(target, reference).reference).toEqual(reference);
    });
  });

  // D-15: the operating system replaces a notification with the same tag rather than stacking a
  // second, and the withdrawal names the same tag.
  it('is tagged by the request, so one question is one notification', () => {
    expect(PushMessage.permissionRequested(target, reference, {}).tag).toBe('req-1');
    expect(PushMessage.permissionResolved(target, reference).tag).toBe('req-1');
  });

  describe('the approval of the device — plan 17, F3', () => {
    // S-119: about the phone itself, so it carries no request and no words of its own.
    it('is about the device, carries no request and no parameter, and is meant to be seen', () => {
      const message = PushMessage.deviceApproved(target);

      expect(message.kind).toBe('deviceApproved');
      expect(message.reference).toBeNull();
      expect(message.params).toEqual({});
      expect(message.isSilent).toBe(false);
    });

    it('is tagged by the device, apart from every request', () => {
      expect(PushMessage.deviceApproved(target).tag).toBe('device:dev_1');
    });
  });

  it('keeps the device it is going to, and the language it is rendered in', () => {
    const message = PushMessage.permissionRequested(target, reference, {});

    expect(message.target.deviceId).toBe('dev_1');
    expect(message.target.locale.value).toBe('pt-BR');
  });
});

// Plan 17, B-12: the test notification the owner asks for from the devices screen.
describe('PushMessage.test — plan 17, D-06', () => {
  const testMessage = (): PushMessage => PushMessage.test(target);

  // S-49: no session, no request, no command, no file, no output.
  it('carries nothing but the device it is going to — S-49', () => {
    const message = testMessage();

    expect(message.kind).toBe('test');
    expect(message.reference).toBeNull();
    expect(message.params).toEqual({});
    expect(message.target).toEqual(target);
  });

  // S-57: its own tag — neither a request's nor the approval's.
  it('has a tag of its own, apart from every request and from the approval — S-57', () => {
    const tag = testMessage().tag;

    expect(tag).toBe('test:dev_1');
    expect(tag).not.toBe(PushMessage.deviceApproved(target).tag);
    expect(tag).not.toBe(PushMessage.permissionResolved(target, reference).tag);
    expect(tag).not.toBe(reference.requestId);
  });

  it('is meant to be seen', () => {
    expect(testMessage().isSilent).toBe(false);
  });
});

// Plan 16, B-25: a threshold of a usage budget crossed (D-14).
describe('PushMessage.budgetAlert — plan 16, B-25', () => {
  const alert = (alertId: string): PushMessage =>
    PushMessage.budgetAlert(target, { alertId, threshold: 80, period: 'month' });

  it('carries the threshold, the period and the alert, and no amount nor folder — S-108', () => {
    const message = alert('alert-1');

    expect(message.kind).toBe('budgetAlert');
    expect(message.reference).toBeNull();
    expect(message.params).toEqual({ alertId: 'alert-1', threshold: '80', period: 'month' });
    expect(message.target).toEqual(target);
    expect(message.isSilent).toBe(false);
  });

  it('is tagged by the alert, so the same crossing never stacks twice — S-108', () => {
    expect(alert('alert-1').tag).toBe('budget:alert-1');
    expect(alert('alert-1').tag).not.toBe(alert('alert-2').tag);
    expect(alert('alert-1').tag).not.toBe(PushMessage.test(target).tag);
  });

  it('still has a tag when the alert came without an id', () => {
    expect(alert(undefined as unknown as string).tag).toBe('budget:');
  });
});

describe('PushMessage.workflowRun — plan 32, B-24', () => {
  const notice = (runId: string, kind: string): PushMessage =>
    PushMessage.workflowRun(target, { runId, kind, workflow: 'Revisar', steps: 4 });

  it('carries the run, the notice, the name and the count — nothing a step said — S-120', () => {
    const message = notice('run-1', 'runFinished');

    expect(message.kind).toBe('workflowRun');
    expect(message.reference).toBeNull();
    expect(message.params).toEqual({
      runId: 'run-1',
      notice: 'runFinished',
      workflow: 'Revisar',
      steps: '4',
    });
    expect(message.isSilent).toBe(false);
    expect(message.decisionId).toBeNull();
  });

  it('is tagged by the run and the notice: one of each, never stacked', () => {
    expect(notice('run-1', 'runFinished').tag).toBe('workflow:run-1:runFinished');
    expect(notice('run-1', 'runFinished').tag).not.toBe(notice('run-1', 'runStarted').tag);
  });
});
