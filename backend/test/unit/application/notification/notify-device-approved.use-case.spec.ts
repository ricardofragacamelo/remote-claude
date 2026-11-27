import { beforeEach, describe, expect, it } from 'vitest';

import { NotifyDeviceApprovedUseCase } from '@application/notification';
import { anApprovedDevice } from '../../../support/builders/device.builder';
import {
  RecordingPushOutcomes,
  RecordingPushSender,
  RecordingPushTokens,
} from '../../../support/fakes/recording-push';

/** Telling a phone it was approved — plan 17, F3. */

let sender: RecordingPushSender;
let tokens: RecordingPushTokens;
let outcomes: RecordingPushOutcomes;

beforeEach(() => {
  sender = new RecordingPushSender();
  tokens = new RecordingPushTokens();
  outcomes = new RecordingPushOutcomes();
});

const notify = (): NotifyDeviceApprovedUseCase =>
  new NotifyDeviceApprovedUseCase(sender, tokens, outcomes);

describe('NotifyDeviceApprovedUseCase', () => {
  it('sends one approval to the device, in its language', async () => {
    const device = anApprovedDevice();

    expect(await notify().execute(device)).toBe('delivered');
    expect(sender.kinds).toEqual(['deviceApproved']);
    expect(sender.sent[0]?.target).toEqual({
      deviceId: device.id,
      token: device.pushToken,
      locale: device.locale,
    });
  });

  // Plan 17, S-21: the outcome goes back to the device — the word, nothing else.
  it('hands the outcome back to the device it was for', async () => {
    const device = anApprovedDevice();

    await notify().execute(device);

    expect(outcomes.recorded).toEqual([
      { userId: device.userId, deviceId: device.id, delivery: 'delivered' },
    ]);
  });

  // S-123 · no token, nothing to send to — and that is said, not thrown.
  it('sends nothing to a device with no token', async () => {
    expect(await notify().execute(anApprovedDevice({ pushToken: null }))).toBe('noToken');
    expect(sender.sent).toHaveLength(0);
  });

  // S-124 · a token the provider says is gone is forgotten; the device stays approved.
  it('forgets a token the provider refused, and tries once', async () => {
    sender.answer = () => 'tokenRejected';
    const device = anApprovedDevice();

    expect(await notify().execute(device)).toBe('tokenRejected');
    expect(tokens.forgotten).toEqual([
      { userId: device.userId, deviceId: device.id, token: 'push-token-abcdef' },
    ]);
    expect(sender.sent).toHaveLength(1);
  });

  // S-124 · D-15: one attempt; a failure is answered, never retried, and the token stays.
  it.each(['failed', 'rejected'] as const)(
    'answers %s once, keeping the token',
    async (delivery) => {
      sender.answer = () => delivery;

      expect(await notify().execute(anApprovedDevice())).toBe(delivery);
      expect(sender.sent).toHaveLength(1);
      expect(tokens.forgotten).toHaveLength(0);
    },
  );
});
