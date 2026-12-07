import { beforeEach, describe, expect, it } from 'vitest';

import {
  NotifyWorkflowRunUseCase,
  PushDispatcher,
  RecordNotificationUseCase,
} from '@application/notification';
import type { Device } from '@domain/auth';
import { anApprovedDevice, deviceOwner } from '../../../support/builders/device.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryNotificationHistoryRepository } from '../../../support/fakes/in-memory-notification-history.repository';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import {
  RecordingPushOutcomes,
  RecordingPushSender,
  RecordingPushTokens,
  StubPushAudience,
} from '../../../support/fakes/recording-push';

const phone = anApprovedDevice({ pushToken: 'token-one' });
const notice = (kind: string) => ({
  userId: deviceOwner,
  runId: 'run-1',
  kind,
  workflowName: 'Revisar',
  steps: 3,
});

let sender: RecordingPushSender;
let tokens: RecordingPushTokens;
let history: InMemoryNotificationHistoryRepository;
let watching: boolean;

function notify(devices: readonly Device[]): NotifyWorkflowRunUseCase {
  const clock = new FixedClock(new Date('2026-12-07T10:00:00.000Z'));
  let n = 0;
  return new NotifyWorkflowRunUseCase(
    new RecordNotificationUseCase(history, clock, { next: () => `n-${String((n += 1))}` }),
    new StubPushAudience(devices),
    { isWatchingRun: () => watching },
    new PushDispatcher(
      sender,
      new ManualScheduler(),
      clock,
      { exhausted: () => undefined, failed: () => undefined },
      new RecordingPushOutcomes(),
      undefined,
      () => 0.5,
    ),
    tokens,
  );
}

beforeEach(() => {
  sender = new RecordingPushSender();
  tokens = new RecordingPushTokens();
  history = new InMemoryNotificationHistoryRepository();
  watching = false;
});

describe('the notices of the runs of the workflows — plan 32, B-24', () => {
  it('keeps it in the centre and pushes it, with the name and the count only — S-120', async () => {
    const outcome = await notify([phone]).execute(notice('runFinished'));

    expect(outcome).toEqual({ kept: true, pushed: 1, silenced: false });
    expect(
      history.entries.map((entry) => [entry.messageKey, entry.params, entry.severity]),
    ).toEqual([['notification.workflow.runFinished', { workflow: 'Revisar', steps: 3 }, 'info']]);
    expect(sender.kinds).toEqual(['workflowRun']);
    expect(sender.sent[0]?.params).toEqual({
      runId: 'run-1',
      notice: 'runFinished',
      workflow: 'Revisar',
      steps: '3',
    });
  });

  it('does not push while a screen of the owner watches the run, and keeps it all the same — S-121', async () => {
    watching = true;
    const outcome = await notify([phone]).execute(notice('runFailed'));

    expect(outcome).toEqual({ kept: true, pushed: 0, silenced: true });
    expect(sender.sent).toEqual([]);
    expect(history.entries[0]?.severity).toBe('error');
  });

  it('keeps one entry per run and notice, however many times it is told', async () => {
    const use = notify([]);
    await use.execute(notice('budget80'));
    await use.execute(notice('budget80'));

    expect(history.entries).toHaveLength(1);
    expect(history.entries[0]?.severity).toBe('warning');
  });

  it('forgets a token the provider refused', async () => {
    sender.answer = () => 'tokenRejected';
    await notify([phone]).execute(notice('runStarted'));

    expect(tokens.forgotten).toHaveLength(1);
  });
});

describe('a folder a workflow watches, gone — plan 32, B-48, S-247', () => {
  it('tells the owner in the centre, with the folder, once per instant', async () => {
    const use = notify([phone]);
    const at = new Date('2026-12-07T10:00:00.000Z');
    await use.watchLost(deviceOwner, 'wf-1', '/srv/app', at);
    await use.watchLost(deviceOwner, 'wf-1', '/srv/app', at);

    expect(
      history.entries.map((entry) => [entry.messageKey, entry.params, entry.severity]),
    ).toEqual([['notification.workflow.watchLost', { folder: '/srv/app' }, 'warning']]);
    expect(sender.sent).toEqual([]);
  });
});

describe('the message of a notify step — plan 32, B-28, S-140', () => {
  const message = (
    overrides: Partial<Parameters<NotifyWorkflowRunUseCase['message']>[0]> = {},
  ) => ({
    userId: deviceOwner,
    runId: 'run-1',
    seq: 2,
    workflowName: 'Revisar',
    message: 'pronto para revisão',
    severity: 'success' as const,
    channels: ['center', 'push'] as const,
    ...overrides,
  });

  it('keeps it in the centre, success as news, and pushes the owner’s words', async () => {
    const reached = await notify([phone]).message(message());

    expect(reached).toEqual(['center', 'push']);
    expect(
      history.entries.map((entry) => [entry.messageKey, entry.params, entry.severity]),
    ).toEqual([
      [
        'notification.workflow.notify',
        { workflow: 'Revisar', message: 'pronto para revisão' },
        'info',
      ],
    ]);
    expect(sender.sent[0]?.params).toMatchObject({
      runId: 'run-1',
      notice: 'notify-2',
      message: 'pronto para revisão',
    });
  });

  it('cuts a long message on the phone, and keeps the severity it had', async () => {
    await notify([phone]).message(
      message({ message: 'x'.repeat(500), severity: 'warning', channels: ['center', 'push'] }),
    );

    expect(history.entries[0]?.severity).toBe('warning');
    expect(sender.sent[0]?.params['message']).toHaveLength(200);
  });

  it('goes only where the step asks, and not to a phone while the run is watched', async () => {
    expect(await notify([phone]).message(message({ channels: ['center'] }))).toEqual(['center']);
    expect(sender.sent).toEqual([]);

    watching = true;
    expect(await notify([phone]).message(message({ channels: ['push'] }))).toEqual([]);
    watching = false;
    expect(await notify([]).message(message({ channels: ['push'] }))).toEqual([]);
    expect(await notify([phone]).message(message({ channels: ['push'] }))).toEqual(['push']);
    expect(history.entries).toHaveLength(1);
  });
});
