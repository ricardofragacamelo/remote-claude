import { DeviceLabel, DeviceNotFoundError, DeviceRenameForbiddenError } from '@domain/auth';
import type { Device, UserId } from '@domain/auth';
import type { DeviceContext } from './device-context';

/** Who is renaming which device, to what. */
export interface RenameDeviceCommand {
  readonly userId: UserId;
  readonly deviceId: string;

  /** The new label, untrimmed as it arrived; `null` takes it away. */
  readonly label: string | null;

  /** The installation the caller is using, or `null` for the browser — the only one allowed. */
  readonly callerInstallId: string | null;
}

/**
 * The owner naming one of their devices (plan 17, D-03).
 *
 * The label is the **owner's**, apart from the name the app reports: reopening the app rewrites the
 * reported name and never the label (S-36). And only the browser gives it — a device asking is
 * refused, for the reason a device may not approve one: the list where a person recognises a phone
 * must not be editable by the phone (S-38).
 *
 * The same label again writes nothing and records nothing (S-37). A real change reaches the trail as
 * `device.renamed`, with the label before and after.
 */
export class RenameDeviceUseCase {
  constructor(private readonly context: DeviceContext) {}

  /**
   * @throws {DeviceRenameForbiddenError} when the caller is a device
   * @throws {import('@domain/auth').InvalidDeviceLabelError} for a label the rule refuses
   * @throws {DeviceNotFoundError} when no device of this user has that id
   */
  async execute(command: RenameDeviceCommand): Promise<Device> {
    if (command.callerInstallId !== null) {
      throw new DeviceRenameForbiddenError(command.callerInstallId);
    }

    const label = command.label === null ? null : DeviceLabel.create(command.label);
    const device = await this.context.devices.findById(command.userId, command.deviceId);
    if (device === null) {
      throw new DeviceNotFoundError(command.deviceId);
    }

    const renamed = device.rename(label);
    if (renamed === device) {
      return device;
    }

    const stored = await this.context.devices.relabel(renamed);
    if (stored === null) {
      throw new DeviceNotFoundError(command.deviceId);
    }

    await this.context.trail.execute({
      userId: command.userId,
      kind: 'device.renamed',
      subjectId: device.id,
      subjectLabel: stored.displayName,
      details: { from: device.snapshot().label, to: stored.snapshot().label },
      at: this.context.clock.now(),
    });

    return stored;
  }
}
