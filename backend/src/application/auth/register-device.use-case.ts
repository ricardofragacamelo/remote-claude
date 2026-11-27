import { Device } from '@domain/auth';
import type { DeviceRefresh } from '@domain/auth';
import type { IdGenerator } from '@domain/shared';
import type { RegisterDeviceCommand } from './commands/register-device.command';
import type { DeviceContext } from './device-context';

/**
 * The app saying which installation it is.
 *
 * Registering the same installation again **updates** the row and never adds one, and never
 * changes the status: the app calls this on every login and on every push-token rotation (D-13),
 * so a second call has to be the cheapest thing in the flow. A revoked device that registers again
 * stays revoked — otherwise reopening the app would undo a revocation (S-02).
 *
 * And it stays revoked **in the database**, not only in the entity (plan 17, B-05): the refresh is
 * an `UPDATE` of what the app reports, never of the status, and what comes back is the row as it
 * stands — so a revocation that landed between the read and the write is what the app is told.
 *
 * Only the **first** registration reaches the trail. Auditing every reopening of the app would
 * bury the three facts somebody investigating actually needs — approved, revoked, by whom — under
 * a row per launch.
 */
export class RegisterDeviceUseCase {
  constructor(
    private readonly context: DeviceContext,
    private readonly ids: IdGenerator,
  ) {}

  /** @returns the device as it now stands — pending on the first call, unchanged after that */
  async execute(command: RegisterDeviceCommand): Promise<Device> {
    const at = this.context.clock.now();
    const update: DeviceRefresh = {
      name: command.name,
      platform: command.platform,
      appVersion: command.appVersion,
      pushToken: command.pushToken,
      locale: command.locale,
      model: command.model,
      osVersion: command.osVersion,
      notificationPermission: command.notificationPermission,
      at,
    };

    const known = await this.context.devices.findByInstallId(command.userId, command.installId);
    const refreshed =
      known === null ? null : await this.context.devices.refresh(known.refresh(update));

    // A known row that vanished before the write is a pending registration the sweep took in the
    // meantime; the app opening again registers it afresh, as it would have a minute later.
    if (refreshed !== null) {
      return refreshed;
    }

    const device = Device.register({ ...command, id: this.ids.next(), at });

    if (!(await this.context.devices.insert(device))) {
      return this.joinWinner(command, update, device);
    }

    await this.context.trail.execute({
      userId: command.userId,
      kind: 'device.registered',
      subjectId: device.id,
      subjectLabel: command.name,
      at,
    });

    return device;
  }

  /**
   * Two first registrations of the same installation raced, and the other one inserted.
   *
   * That one is the device; this call is just one more launch of it — refreshed, not audited. Only
   * if it is gone again by now (the sweep, twice in a millisecond) is the unsaved one answered, and
   * the next launch registers it.
   */
  private async joinWinner(
    command: RegisterDeviceCommand,
    update: DeviceRefresh,
    loser: Device,
  ): Promise<Device> {
    const winner = await this.context.devices.findByInstallId(command.userId, command.installId);
    const refreshed =
      winner === null ? null : await this.context.devices.refresh(winner.refresh(update));

    return refreshed ?? loser;
  }
}
