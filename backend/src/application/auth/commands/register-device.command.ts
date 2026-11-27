import type { DeviceNotificationPermission, DevicePlatform, UserId } from '@domain/auth';

/** What the app says about itself on `POST /devices`. */
export interface RegisterDeviceCommand {
  readonly userId: UserId;
  readonly installId: string;
  readonly name: string;
  readonly platform: DevicePlatform;
  readonly appVersion: string;
  /** Absent is normal: the device still watches sessions, it just does not get a push (S-12). */
  readonly pushToken: string | null;
  /** Whatever the app sent. Unknown or absent becomes `en` rather than a refusal (S-11). */
  readonly locale: string | null;
  /** What the phone is and runs (plan 17, B-06). `null` — an app older than plan 17, which says none. */
  readonly model: string | null;
  readonly osVersion: string | null;
  /** Whether the system lets the app notify. `null` is "the app did not say", never `denied`. */
  readonly notificationPermission: DeviceNotificationPermission | null;
}
