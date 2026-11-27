import type { Device, DevicePushOutcome, UserId } from '@domain/auth';
import type { DeviceContext } from './device-context';

/**
 * Which devices of a user a notification can reach.
 *
 * It exists so that `notification` asks `auth` a question rather than reading its table: the
 * boundary between two modules is a use case, not a repository token
 * (docs/architecture/backend/03-modules.md#fronteiras).
 *
 * **Every** approved device, not the most recent one: notifying only the last active phone fails
 * exactly when the phone was left behind
 * ([D-04](../../../../docs/plans/02-mobile-approval/decisions.md#d-04--todos-ou-o-último)).
 */
export class ListApprovedDevicesUseCase {
  constructor(private readonly context: DeviceContext) {}

  async execute(userId: UserId): Promise<readonly Device[]> {
    return this.context.devices.findApprovedByUser(userId);
  }
}

/**
 * Erasing a push token the provider refused.
 *
 * The device **stays approved**. Revoking it would charge a fresh approval through the browser
 * every time the operating system rotates a token, and the phone would drop out of the flow for
 * a reason nobody caused
 * ([D-13](../../../../docs/plans/02-mobile-approval/decisions.md#d-13--o-token-que-morre-calado)).
 *
 * It is **compare-and-clear** (plan 17, B-05): the token is erased only if it is still the one the
 * provider refused. A rotation that arrived while the refusal was on its way wrote a new token, and
 * erasing that one would lose it (S-07). And it never writes the status, so a revocation in the
 * meantime stays (S-08).
 *
 * A device that has gone in the meantime is simply not there any more, and that is not a failure:
 * there is no token left to erase.
 */
export class ForgetPushTokenUseCase {
  constructor(private readonly context: DeviceContext) {}

  /** @returns whether a token was erased */
  async execute(userId: UserId, deviceId: string, refusedToken: string): Promise<boolean> {
    return this.context.devices.forgetPushToken(userId, deviceId, refusedToken);
  }
}

/** One outcome of a push to one device, as `notification` reports it back. */
export interface RecordPushDeliveryCommand {
  readonly userId: UserId;
  readonly deviceId: string;
  readonly outcome: DevicePushOutcome;
}

/**
 * Keeping what the last push to a device came to (plan 17, D-05) — the word and the instant.
 *
 * It is how the devices screen answers "why did the notification not arrive?" without anybody
 * reading a log. Nothing the push carried is passed in, so nothing of it can be kept: not a title,
 * not a body, not the request it was about (S-26).
 *
 * An outcome for a device revoked or removed in the meantime writes nothing it should not: the
 * statement names two columns and never the status, so it can neither fail the push nor bring the
 * device back (S-25).
 */
export class RecordPushDeliveryUseCase {
  constructor(private readonly context: DeviceContext) {}

  /** @returns whether it was recorded — `false` for a device that is gone, or a stale outcome */
  async execute(command: RecordPushDeliveryCommand): Promise<boolean> {
    return this.context.devices.recordPushDelivery(command.userId, command.deviceId, {
      at: this.context.clock.now(),
      outcome: command.outcome,
    });
  }
}
