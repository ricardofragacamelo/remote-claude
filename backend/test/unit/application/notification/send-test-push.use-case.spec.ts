import { beforeEach, describe, expect, it } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import { DeviceViews, GetDeviceUseCase } from '@application/auth';
import type { PushReadiness } from '@application/auth';
import {
  SendTestPushUseCase,
  TEST_PUSH_INTERVAL_MS,
  TestPushThrottle,
} from '@application/notification';
import { DeviceNotFoundError, UserId } from '@domain/auth';
import {
  DeviceNotReachableError,
  PushNotConfiguredError,
  PushProviderFailedError,
  TestPushRateLimitedError,
} from '@domain/notification';
import {
  aDevice,
  anApprovedDevice,
  aRevokedDevice,
  deviceOwner,
  registeredAt,
} from '../../../support/builders/device.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryDeviceRepository } from '../../../support/fakes/in-memory-device.repository';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import {
  RecordingPushOutcomes,
  RecordingPushSender,
  RecordingPushTokens,
} from '../../../support/fakes/recording-push';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const RECENT_APP = '0.0.2+2';

let devices: InMemoryDeviceRepository;
let events: RecordingAuditEvents;
let provider: RecordingPushSender;
let outcomes: RecordingPushOutcomes;
let tokens: RecordingPushTokens;
let clock: FixedClock;
let configured: boolean;
let throttle: TestPushThrottle;

const readiness: PushReadiness = { isConfigured: () => Promise.resolve(configured) };

beforeEach(() => {
  devices = new InMemoryDeviceRepository();
  events = new RecordingAuditEvents();
  provider = new RecordingPushSender();
  outcomes = new RecordingPushOutcomes();
  tokens = new RecordingPushTokens();
  clock = new FixedClock(new Date(registeredAt.getTime() + 60_000));
  configured = true;
  throttle = new TestPushThrottle();
});

function useCase(): SendTestPushUseCase {
  const connections = { closeForDevice: () => 0, countForDevice: () => 0 };

  return new SendTestPushUseCase(
    readiness,
    new GetDeviceUseCase(devices, new DeviceViews(connections, clock)),
    throttle,
    provider,
    outcomes,
    tokens,
    new RecordAuditEventUseCase(events, new SequentialIds()),
    clock,
  );
}

const send = (deviceId = 'dev_1'): ReturnType<SendTestPushUseCase['execute']> =>
  useCase().execute({ userId: deviceOwner, deviceId });

describe('SendTestPushUseCase — plan 17, B-12', () => {
  // S-48
  it('sends one, in the language of the device, records the delivery and audits it — S-48', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP, locale: 'pt-BR' }));

    const sent = await send();

    expect(sent).toEqual({ outcome: 'delivered', at: clock.now() });
    expect(provider.kinds).toEqual(['test']);
    expect(provider.sent[0]?.target).toMatchObject({
      deviceId: 'dev_1',
      token: 'push-token-abcdef',
    });
    expect(provider.sent[0]?.target.locale.value).toBe('pt-BR');
    expect(outcomes.recorded).toEqual([
      { userId: deviceOwner, deviceId: 'dev_1', delivery: 'delivered' },
    ]);
    expect(events.appended.map((event) => [event.kind, event.subjectId, event.details])).toEqual([
      ['device.pushTested', 'dev_1', { outcome: 'delivered' }],
    ]);
  });

  // S-54
  it('answers 503 before anything when no push can go out — S-54', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
    configured = false;

    await expect(send()).rejects.toThrow(PushNotConfiguredError);
    await expect(send('nope')).rejects.toThrow(PushNotConfiguredError);
    expect(provider.sent).toEqual([]);
    expect(events.kinds).toEqual([]);
  });

  it("answers not found for somebody else's device, as for one that does not exist", async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP, userId: UserId.create('auth|x') }));

    await expect(send()).rejects.toThrow(DeviceNotFoundError);
    await expect(send('nope')).rejects.toThrow(DeviceNotFoundError);
  });

  // S-50, S-51, S-76: each reason, nothing sent, nothing audited, no slot taken.
  it.each([
    ['notApproved', () => aDevice({ appVersion: RECENT_APP })],
    ['notApproved', () => aRevokedDevice({ appVersion: RECENT_APP })],
    ['noPushToken', () => anApprovedDevice({ appVersion: RECENT_APP, pushToken: null })],
    ['appTooOld', () => anApprovedDevice({ appVersion: '0.0.1+1' })],
    ['appTooOld', () => anApprovedDevice({ appVersion: 'e2e' })],
  ])('refuses with %s, and sends nothing — S-50, S-51, S-76', async (reason, device) => {
    devices.seed(device());

    await expect(send()).rejects.toMatchObject({
      code: 'DEVICE_NOT_REACHABLE',
      params: { reason },
    });
    expect(provider.sent).toEqual([]);
    expect(events.kinds).toEqual([]);

    // No slot was taken: once the device is reachable, the test goes at once.
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
    await expect(send()).resolves.toMatchObject({ outcome: 'delivered' });
  });

  // S-52
  it('forgets a refused token, keeps the device approved, and answers tokenRejected — S-52', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
    provider.answer = () => 'tokenRejected';

    await expect(send()).rejects.toEqual(new DeviceNotReachableError('tokenRejected'));
    expect(tokens.forgotten).toEqual([
      { userId: deviceOwner, deviceId: 'dev_1', token: 'push-token-abcdef' },
    ]);
    expect(outcomes.recorded.map((outcome) => outcome.delivery)).toEqual(['tokenRejected']);
    expect(events.appended[0]?.details).toEqual({ outcome: 'tokenRejected' });
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('approved');
  });

  // S-53
  it.each(['failed', 'rejected'] as const)(
    'answers PUSH_PROVIDER_FAILED when the provider %s, with the outcome recorded — S-53',
    async (delivery) => {
      devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
      provider.answer = () => delivery;

      await expect(send()).rejects.toEqual(new PushProviderFailedError(delivery));
      expect(provider.sent).toHaveLength(1);
      expect(outcomes.recorded.map((outcome) => outcome.delivery)).toEqual([delivery]);
      expect(tokens.forgotten).toEqual([]);
      expect(events.appended[0]?.details).toEqual({ outcome: delivery });
    },
  );

  // S-55
  it('refuses a second test inside thirty seconds with the seconds left, and passes at thirty — S-55', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
    await send();

    clock.advance(TEST_PUSH_INTERVAL_MS - 1_000);
    await expect(send()).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'testPush', retryAfterSeconds: 1 },
    });

    clock.advance(1_000);
    await expect(send()).resolves.toMatchObject({ outcome: 'delivered' });
    expect(provider.sent).toHaveLength(2);
  });

  // S-56
  it('sends one when two tests of the same device arrive together — S-56', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));

    const results = await Promise.allSettled([send(), send()]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((result) => result.status === 'rejected');
    expect((refused as PromiseRejectedResult).reason).toBeInstanceOf(TestPushRateLimitedError);
    expect(provider.sent).toHaveLength(1);
  });

  it('limits each device on its own', async () => {
    devices.seed(
      anApprovedDevice({ appVersion: RECENT_APP }),
      anApprovedDevice({ id: 'dev_2', installId: 'install-2', appVersion: RECENT_APP }),
    );

    await send('dev_1');
    await expect(send('dev_2')).resolves.toMatchObject({ outcome: 'delivered' });
  });

  it('fails when the trail cannot take it — a fact of the account not recorded is not done', async () => {
    devices.seed(anApprovedDevice({ appVersion: RECENT_APP }));
    events.failure = new Error('the trail is away');

    await expect(send()).rejects.toThrow('the trail is away');
  });
});

describe('TestPushThrottle', () => {
  it('forgets the devices whose interval has passed', () => {
    const at = new Date('2026-11-27T12:00:00.000Z');
    const limiter = new TestPushThrottle(1_000);

    limiter.take('a', at);
    limiter.take('b', new Date(at.getTime() + 1_000));

    // `a` was forgotten when `b` was taken, so it passes again inside `b`'s interval.
    expect(() => {
      limiter.take('a', new Date(at.getTime() + 1_000));
    }).not.toThrow();
    expect(() => {
      limiter.take('b', new Date(at.getTime() + 1_500));
    }).toThrow(TestPushRateLimitedError);
  });

  it('rounds the seconds left up — never "retry in zero seconds"', () => {
    const at = new Date('2026-11-27T12:00:00.000Z');
    const limiter = new TestPushThrottle();
    limiter.take('a', at);

    expect(() => {
      limiter.take('a', new Date(at.getTime() + TEST_PUSH_INTERVAL_MS - 1));
    }).toThrow(
      expect.objectContaining({
        params: expect.objectContaining({ retryAfterSeconds: 1 }),
      }) as Error,
    );
  });
});
