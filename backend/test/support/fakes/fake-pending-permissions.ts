import type { PendingPermission, PendingPermissions } from '@application/decision';

/** The pending requests of the sessions, as a list a test fills. */
export class FakePendingPermissions implements PendingPermissions {
  readonly pending: PendingPermission[] = [];

  pendingOf(userId: string): readonly PendingPermission[] {
    return this.pending.filter((request) => request.userId === userId);
  }

  find(requestId: string): PendingPermission | null {
    return this.pending.find((request) => request.requestId === requestId) ?? null;
  }
}
