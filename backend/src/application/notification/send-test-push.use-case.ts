import type { RecordAuditEventUseCase } from '@application/audit';
import type { GetDeviceUseCase, PushReadiness } from '@application/auth';
import type { UserId } from '@domain/auth';
import {
  DeviceNotReachableError,
  PushMessage,
  PushNotConfiguredError,
  PushProviderFailedError,
  recognisesTestPush,
} from '@domain/notification';
import type { Clock } from '@domain/shared';
import type { PushSender } from './ports/push.port';
import type { PushOutcomes } from './ports/push-outcome.port';
import type { PushTokenRegistry } from './ports/push-token-registry.port';
import type { TestPushThrottle } from './test-push-throttle';

/** Who asks for a test, and of which of their devices. */
export interface SendTestPushCommand {
  readonly userId: UserId;
  readonly deviceId: string;
}

/** A test the provider took — the only outcome that is not an error. */
export interface TestPushDelivered {
  readonly outcome: 'delivered';
  readonly at: Date;
}

/**
 * "Does a notification reach this phone?" — answered by sending one (plan 17, D-06).
 *
 * `notification`'s, because it is the module that knows **how** to notify; the device is asked of
 * `auth` by use case, never by table. In this order, each refusal before anything costs more:
 *
 * 1. **no credential** → `503`, before the device is even read;
 * 2. **the device** — not the caller's, or a pending one past its deadline → `404`;
 * 3. **its state** — not approved, no token, an app too old to show the kind → `409` with the reason.
 *    A permission push only ever reaches an approved device with a token; testing another path would
 *    prove nothing;
 * 4. **the limit** — one every thirty seconds per device → `429`, taken only here, right before the
 *    provider, so a `409` costs no slot;
 * 5. **one attempt, awaited** — the person is looking at the phone; none of the retries a permission
 *    push gets. Its outcome goes back to the device (D-05), a refused token is forgotten
 *    compare-and-clear and the device stays approved, and the attempt reaches the trail as
 *    `device.pushTested` with the outcome — "why did my phone ring at 3 a.m.?" has an answer.
 *
 * Only `delivered` answers; `tokenRejected` is `409`, `failed`/`rejected` are `502`. Never a `200`
 * with a failure in it.
 */
export class SendTestPushUseCase {
  constructor(
    private readonly readiness: PushReadiness,
    private readonly devices: GetDeviceUseCase,
    private readonly throttle: TestPushThrottle,
    private readonly sender: PushSender,
    private readonly outcomes: PushOutcomes,
    private readonly tokens: PushTokenRegistry,
    private readonly trail: RecordAuditEventUseCase,
    private readonly clock: Clock,
  ) {}

  /**
   * @throws {PushNotConfiguredError} no push credential on this server
   * @throws {import('@domain/auth').DeviceNotFoundError} no visible device of this user with that id
   * @throws {DeviceNotReachableError} not approved, no token, an app too old — or the token was
   *   refused just now
   * @throws {import('@domain/notification').TestPushRateLimitedError} tested less than thirty
   *   seconds ago
   * @throws {PushProviderFailedError} the provider failed, or refused the message
   */
  async execute(command: SendTestPushCommand): Promise<TestPushDelivered> {
    if (!(await this.readiness.isConfigured())) {
      throw new PushNotConfiguredError();
    }

    const { device } = await this.devices.execute(command.userId, command.deviceId);

    // In the order the screen fixes them: approve it, open the app, update the app.
    if (device.status !== 'approved') {
      throw new DeviceNotReachableError('notApproved');
    }

    const token = device.pushToken;
    if (token === null) {
      throw new DeviceNotReachableError('noPushToken');
    }

    if (!recognisesTestPush(device.snapshot().appVersion)) {
      throw new DeviceNotReachableError('appTooOld');
    }

    const at = this.clock.now();
    this.throttle.take(`${command.userId.value}:${device.id}`, at);

    const { delivery } = await this.sender.send(
      PushMessage.test({ deviceId: device.id, token, locale: device.locale }),
    );

    await this.outcomes.record({ userId: command.userId, deviceId: device.id, delivery });

    if (delivery === 'tokenRejected') {
      await this.tokens.forget({ userId: command.userId, deviceId: device.id, token });
    }

    await this.trail.execute({
      userId: command.userId,
      kind: 'device.pushTested',
      subjectId: device.id,
      subjectLabel: device.displayName,
      details: { outcome: delivery },
      at,
    });

    if (delivery === 'delivered') {
      return { outcome: 'delivered', at };
    }

    throw delivery === 'tokenRejected'
      ? new DeviceNotReachableError('tokenRejected')
      : new PushProviderFailedError(delivery);
  }
}
