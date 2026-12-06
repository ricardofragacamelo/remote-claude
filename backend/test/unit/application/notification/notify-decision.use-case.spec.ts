import { beforeEach, describe, expect, it } from 'vitest';

import {
  NotificationRegistry,
  NotifyDecisionUseCase,
  PushDispatcher,
} from '@application/notification';
import type { Device } from '@domain/auth';
import { anApprovedDevice, deviceOwner } from '../../../support/builders/device.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import {
  RecordingPushOutcomes,
  RecordingPushSender,
  RecordingPushTokens,
  StubPushAudience,
} from '../../../support/fakes/recording-push';

const phone = anApprovedDevice({ pushToken: 'token-one' });
const tablet = anApprovedDevice({ id: 'dev_2', installId: 'install-2', pushToken: 'token-two' });
const push = { userId: deviceOwner, decisionId: 'dec-1' };

let sender: RecordingPushSender;
let tokens: RecordingPushTokens;
let dispatcher: PushDispatcher;

beforeEach(() => {
  sender = new RecordingPushSender();
  tokens = new RecordingPushTokens();
  dispatcher = new PushDispatcher(
    sender,
    new ManualScheduler(),
    new FixedClock(new Date('2026-12-06T12:00:00.000Z')),
    { exhausted: () => undefined, failed: () => undefined },
    new RecordingPushOutcomes(),
    undefined,
    () => 0.5,
  );
});

/** The use case over these devices; somebody watching changes nothing for a decision (D-13). */
function notify(devices: readonly Device[]): NotifyDecisionUseCase {
  return new NotifyDecisionUseCase(
    new StubPushAudience(devices, true),
    dispatcher,
    tokens,
    new NotificationRegistry(),
  );
}

describe('the push of a decision (plan 31, B-10)', () => {
  it('goes to every approved device, even with somebody watching, once — S-57, S-60', async () => {
    const use = notify([phone, tablet]);

    expect(await use.opened(push)).toBe('announced');
    expect(await use.opened(push)).toBe('alreadyAnnounced');
    expect(sender.kinds).toEqual(['decision', 'decision']);
    expect(sender.sent.map((message) => message.tag)).toEqual(['decision:dec-1', 'decision:dec-1']);
  });

  it('is withdrawn by its tag from the devices that were told — S-58', async () => {
    const use = notify([phone]);
    await use.opened(push);

    expect(await use.closedDecision(push)).toBe(1);
    expect(sender.kinds).toEqual(['decision', 'decisionResolved']);
    expect(await use.closedDecision(push)).toBe(0);
  });

  it('sends nothing for a decision closed before its push went out — S-59', async () => {
    const use = notify([phone]);
    await use.closedDecision(push);

    expect(await use.opened(push)).toBe('alreadyClosed');
    expect(sender.sent).toEqual([]);
  });

  it('has nobody to tell without an approved device with a token, and opens anyway — S-62', async () => {
    const silent = anApprovedDevice({ id: 'dev_3', installId: 'install-3', pushToken: null });

    expect(await notify([silent]).opened(push)).toBe('nobodyToTell');
    expect(await notify([]).opened(push)).toBe('nobodyToTell');
  });

  it('reminds under the same tag, with the words of a reminder — D-10', async () => {
    const use = notify([phone]);
    await use.opened(push);

    expect(await use.reminded(push)).toBe('announced');
    expect(sender.sent.map((message) => message.params['reminder'])).toEqual(['false', 'true']);
  });

  it('forgets a token the provider refused, keeping the device', async () => {
    sender.answer = () => 'tokenRejected';
    await notify([phone]).opened(push);

    expect(tokens.forgotten).toEqual([
      { userId: deviceOwner, deviceId: phone.id, token: 'token-one' },
    ]);
  });

  it('remembers a bounded number of closed decisions', async () => {
    const use = notify([phone]);
    for (let index = 0; index <= 1_000; index += 1) {
      await use.closedDecision({ ...push, decisionId: `d${String(index)}` });
    }

    expect(await use.opened({ ...push, decisionId: 'd0' })).toBe('announced');
    expect(await use.opened({ ...push, decisionId: 'd1000' })).toBe('alreadyClosed');
  });
});
