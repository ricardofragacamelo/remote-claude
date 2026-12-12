import type { SessionModeSetter } from '@application/permission';
import type { SetSessionPermissionModeUseCase } from '@application/session';
import type { UserId } from '@domain/auth';
import type { PermissionMode, SessionId } from '@domain/session';

/**
 * The mode a plan a workflow approved goes on in (plan 35, D-14), set as the client's
 * `session.setPermissionMode` sets it — on the engine and on the session, in the owner's name.
 */
export class SessionModeSetterAdapter implements SessionModeSetter {
  constructor(private readonly setMode: SetSessionPermissionModeUseCase) {}

  set(sessionId: SessionId, mode: PermissionMode, userId: UserId): Promise<void> {
    return this.setMode.execute(sessionId.value, mode, userId);
  }
}
