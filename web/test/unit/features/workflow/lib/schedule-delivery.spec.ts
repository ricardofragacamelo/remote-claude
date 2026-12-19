import { describe, expect, it } from 'vitest';
import type { WorkflowRunError, WorkflowScheduleMiss } from '@remote-claude/contracts';

import { deliveryFailureOf } from '@/features/workflow/lib/delivery-failure';
import { hasMissed, missReasonKey, missedTimes } from '@/features/workflow/lib/schedule-view';

const anError = (overrides: Partial<WorkflowRunError> = {}): WorkflowRunError => ({
  kind: 'deliveryFailed',
  messageKey: 'workflow.runError.deliveryFailed',
  params: { channel: 'mail', outcome: 'refused' },
  details: null,
  log: null,
  diagnosis: null,
  remediations: ['retry', 'ignoreAndContinue'],
  open: true,
  ...overrides,
});

describe('the missed times of a schedule — plan 37, B-16, S-97', () => {
  it('names each reason, and another one generically', () => {
    expect(missReasonKey('backendDown')).toBe('workflow.missReason.backendDown');
    expect(missReasonKey('workspaceBusy')).toBe('workflow.missReason.workspaceBusy');
    expect(missReasonKey('solarFlare')).toBe('workflow.missReason.unknown');
  });

  it('counts each record and the times it skipped', () => {
    const missed: WorkflowScheduleMiss[] = [
      { at: '2026-12-18T09:00:00Z', reason: 'paused', skipped: 2 },
      { at: '2026-12-17T09:00:00Z', reason: 'rate', skipped: 0 },
    ];
    expect(missedTimes(missed)).toBe(4);
    expect(missedTimes([])).toBe(0);
    const schedule = { cron: '0 9 * * *', timezone: 'UTC', nextFireAt: null, lastFiredAt: null };
    expect(hasMissed({ ...schedule, missed })).toBe(true);
    expect(hasMissed({ ...schedule, missed: [] })).toBe(false);
  });
});

describe('a failed delivery, in words — plan 37, B-16, S-98', () => {
  it('names the channel and the outcome, with the status of an answer', () => {
    expect(deliveryFailureOf(anError())).toEqual({
      channel: 'mail',
      channelKey: 'workflow.delivery.mail',
      outcomeKey: 'workflow.deliveryOutcome.refused',
      params: { status: '', outcome: 'refused' },
    });
    expect(
      deliveryFailureOf(
        anError({ params: { channel: 'webhook', outcome: 'status', status: 503 } }),
      ),
    ).toMatchObject({
      channelKey: 'workflow.delivery.webhook',
      outcomeKey: 'workflow.deliveryOutcome.status',
      params: { status: 503, outcome: 'status' },
    });
  });

  it('says a channel or an outcome it does not know generically', () => {
    expect(
      deliveryFailureOf(anError({ params: { channel: 'pigeon', outcome: 'lost' } })),
    ).toMatchObject({
      channelKey: 'workflow.delivery.channel',
      outcomeKey: 'workflow.deliveryOutcome.other',
      params: { outcome: 'lost' },
    });
    expect(deliveryFailureOf(anError({ params: { channel: 'mail' } }))).toMatchObject({
      outcomeKey: 'workflow.deliveryOutcome.other',
      params: { outcome: '' },
    });
  });

  it('is nothing for another error, or the one of a notify', () => {
    expect(deliveryFailureOf(anError({ kind: 'timeout' }))).toBeNull();
    expect(deliveryFailureOf(anError({ params: { channels: 'push,center' } }))).toBeNull();
  });
});
