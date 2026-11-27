import {
  assertRecentlyAuthenticated,
  DeviceApprovalForbiddenError,
  DeviceNotFoundError,
  PENDING_DEVICE_TTL_MS,
} from '@domain/auth';
import type { Device, UserId } from '@domain/auth';
import type { DeviceContext } from './device-context';
import type { DeviceEvents } from './ports/device-events.port';

/** Who is asking, and from where. */
export interface ApproveDeviceCommand {
  readonly userId: UserId;
  readonly deviceId: string;

  /**
   * The installation the caller is using, when the caller is a device.
   *
   * `null` is the browser, which is the only thing allowed to approve. It arrives as an argument
   * rather than being looked up because it is a fact about the **request**, not about a row.
   */
  readonly callerInstallId: string | null;

  /**
   * When the caller last typed a credential — the token's `auth_time`, `null` when it carries none.
   * Approving needs it recent (plan 17, D-12); a token without it is refused, never let through.
   */
  readonly authTime: Date | null;
}

/**
 * The sentence an approval refused for an old login carries — what the person was about to do. The
 * code is the shared `STEP_UP_REQUIRED`; the words are the devices screen's (plan 17, B-33).
 */
export const DEVICE_APPROVAL_STEP_UP_MESSAGE_KEY = 'devices.error.stepUpRequired';

/**
 * Somebody letting a phone decide, from a session that is already trusted.
 *
 * Approval comes from the browser and from nowhere else. If an approved device could approve the
 * next one, one compromised phone would approve its successor and the registration would stop
 * proving anything — so the refusal is on **any** caller that is a device, not only on the one
 * approving itself ([D-02](../../../../docs/plans/02-mobile-approval/decisions.md), S-06).
 *
 * Approving twice changes nothing (two tabs, one slow page). Approving a revoked device is
 * refused by the entity: bringing a phone back is registering it again, deliberately.
 *
 * A real approval is also **published**, so the phone can be told it may decide now — without it,
 * the phone found out only the next time it registered (plan 17, F3). Publishing never fails the
 * approval: the bus swallows what its consumers throw.
 *
 * And it needs a **recent login** (plan 17, D-12): approving authorises in advance whoever holds a
 * phone, and a browser left open somewhere must not be enough. The check is the terminal's
 * (`auth_time` within a window of its own), asked **last** — after the caller, the device and the
 * entity have all said there is an approval to make — so nobody is sent to the provider to find out
 * the device is gone, revoked or already approved. Refused, nothing is written and nothing reaches
 * the trail: nothing was decided. Only approving asks; taking power away never does.
 */
export class ApproveDeviceUseCase {
  constructor(
    private readonly context: DeviceContext,
    private readonly events: DeviceEvents,
    private readonly stepUpWindowMs: number,
    private readonly ttlMs: number = PENDING_DEVICE_TTL_MS,
  ) {}

  /**
   * @throws {DeviceApprovalForbiddenError} when the caller is itself a device
   * @throws {DeviceNotFoundError} when no device of this user has that id, or the pending
   *   registration has sat past the deadline
   * @throws {import('@domain/auth').DeviceRevokedError} when the device has been revoked
   * @throws {import('@domain/auth').StepUpRequiredError} when the caller's login is older than the
   *   window, or the token says nothing of it — the device stays pending
   */
  async execute(command: ApproveDeviceCommand): Promise<Device> {
    if (command.callerInstallId !== null) {
      throw new DeviceApprovalForbiddenError(command.callerInstallId);
    }

    const at = this.context.clock.now();
    const device = await this.context.devices.findById(command.userId, command.deviceId);

    // A registration past the deadline is gone whether or not the sweep has run yet. Letting the
    // timing of a background job decide whether a forgotten device can still be approved would
    // make the rule a race — and on the wrong side of it, the click authorises a phone that the
    // list was supposed to have stopped showing days ago (S-60).
    if (device === null || device.hasPendingExpired(at, this.ttlMs)) {
      throw new DeviceNotFoundError(command.deviceId);
    }

    const approved = device.approve(at);

    // Already approved is the same object, so nothing is written and nothing is audited: a second
    // click is not a second approval, and a trail that says it was makes the first one harder to
    // find.
    if (approved === device) {
      return device;
    }

    assertRecentlyAuthenticated(
      command,
      at,
      this.stepUpWindowMs,
      DEVICE_APPROVAL_STEP_UP_MESSAGE_KEY,
    );

    // The statement is guarded on `pending`: a revocation that landed after the read makes it
    // match nothing, and the device stays revoked (plan 17, B-05, S-09, S-10).
    const stored = await this.context.devices.approve(approved);
    if (stored === null) {
      return this.settled(command, at);
    }

    await this.context.trail.execute({
      userId: command.userId,
      kind: 'device.approved',
      subjectId: device.id,
      subjectLabel: stored.displayName,
      at,
    });
    this.events.approved({ device: stored });

    return stored;
  }

  /**
   * The approval matched nothing: the device stopped being pending between the read and the write.
   *
   * Read again, and judged again by the entity. Revoked in the meantime is refused, exactly as if
   * the revocation had come first (S-10); approved by another tab is the no-op a second click is;
   * gone — the sweep — is not found. Nothing is audited and nothing is published: this call
   * approved nothing.
   *
   * @throws {DeviceNotFoundError} when the row is gone
   * @throws {import('@domain/auth').DeviceRevokedError} when it was revoked in the meantime
   */
  private async settled(command: ApproveDeviceCommand, at: Date): Promise<Device> {
    const current = await this.context.devices.findById(command.userId, command.deviceId);
    if (current === null) {
      throw new DeviceNotFoundError(command.deviceId);
    }

    current.approve(at);

    return current;
  }
}
