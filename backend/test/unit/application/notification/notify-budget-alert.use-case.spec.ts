import { describe, expect, it } from 'vitest';

import { NotifyBudgetAlertUseCase } from '@application/notification';
import { anApprovedDevice, deviceOwner } from '../../../support/builders/device.builder';
import {
  RecordingPushOutcomes,
  RecordingPushSender,
  StubPushAudience,
} from '../../../support/fakes/recording-push';

const ALERT = { userId: deviceOwner, alertId: 'alert-1', threshold: 80, period: 'day' } as const;

/**
 * The alert of a budget reaching every approved phone of its owner (plan 16, B-25, D-14): one
 * attempt each, in each phone's language, its outcome handed back to the device.
 */
describe('NotifyBudgetAlertUseCase — plan 16, B-25', () => {
  it('pushes to every approved phone with a token, in its language, once — S-108', async () => {
    const sender = new RecordingPushSender();
    const outcomes = new RecordingPushOutcomes();
    const audience = new StubPushAudience([
      anApprovedDevice({ id: 'dev_en', locale: 'en' }),
      anApprovedDevice({ id: 'dev_pt', locale: 'pt-BR' }),
      anApprovedDevice({ id: 'dev_silent', pushToken: null }),
    ]);
    sender.answer = (message) => (message.target.deviceId === 'dev_pt' ? 'failed' : 'delivered');

    const sent = await new NotifyBudgetAlertUseCase(audience, sender, outcomes).execute(ALERT);

    expect(sent).toBe(2);
    expect(sender.deviceIds).toEqual(['dev_en', 'dev_pt']);
    expect(sender.kinds).toEqual(['budgetAlert', 'budgetAlert']);
    expect(sender.sent.map((message) => message.target.locale.value)).toEqual(['en', 'pt-BR']);
    expect(sender.sent[0]?.params).toEqual({ alertId: 'alert-1', threshold: '80', period: 'day' });
    expect(outcomes.recorded).toEqual([
      { userId: deviceOwner, deviceId: 'dev_en', delivery: 'delivered' },
      { userId: deviceOwner, deviceId: 'dev_pt', delivery: 'failed' },
    ]);
  });

  it('sends nothing to an owner with no phone', async () => {
    const sender = new RecordingPushSender();

    const sent = await new NotifyBudgetAlertUseCase(
      new StubPushAudience([]),
      sender,
      new RecordingPushOutcomes(),
    ).execute(ALERT);

    expect(sent).toBe(0);
    expect(sender.sent).toEqual([]);
  });
});
