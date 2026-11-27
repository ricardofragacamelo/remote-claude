import type { UserId } from '@domain/auth';
import type { DeviceContext } from './device-context';

/**
 * The window of the last access: at most one write per device in it (plan 17, D-02).
 *
 * The app reconnects every time it comes back from the background, and every reconnection would
 * otherwise be a write. Five minutes is finer than anything the screen says ("seen 2 hours ago").
 */
export const DEVICE_SEEN_WINDOW_MS = 5 * 60 * 1000;

/**
 * A device showing up — its handshake on the socket went through — moving its last access forward.
 *
 * Only the instant is kept: no address, no user agent, no place (D-02). A handshake that was
 * refused never gets here — the socket is closed with `4401` first — so a revoked or unknown
 * installation touches nothing (S-17); and the statement is guarded on "not revoked" besides, for
 * the revocation that lands between the handshake and this write.
 */
export class TouchDeviceUseCase {
  constructor(
    private readonly context: DeviceContext,
    private readonly windowMs: number = DEVICE_SEEN_WINDOW_MS,
  ) {}

  /** @returns whether the last access moved — `false` inside the window */
  async execute(userId: UserId, installId: string): Promise<boolean> {
    return this.context.devices.touch(userId, installId, this.context.clock.now(), this.windowMs);
  }
}
