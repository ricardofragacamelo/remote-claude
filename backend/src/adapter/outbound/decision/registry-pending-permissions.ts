import type { PendingPermission, PendingPermissions } from '@application/decision';
import { requestedPayload } from '@application/permission';
import type { PermissionRegistry } from '@application/permission';
import { UserId } from '@domain/auth';
import type { PermissionRequest } from '@domain/permission';

/**
 * The pending requests of the sessions, as the box projects them (plan 31, B-07, D-02) — read from
 * the registry at the moment, described by `permission`'s own `requestedPayload`: the card in the
 * box is the card the session shows, and the box never reads the tool's name or input itself. Built
 * by the module's factory, like every class here that holds no decorator.
 */
export class RegistryPendingPermissions implements PendingPermissions {
  /**
   * @param ruleLifetimeMs how long a rule granted from a request would live — the installation's,
   *   which the card of a permission shows before anybody chooses
   */
  constructor(
    private readonly registry: PermissionRegistry,
    /** A number, or the permissions' configuration in force — it changes on the settings screen. */
    private readonly lifetime: number | { readonly ruleLifetimeMs: number },
  ) {}

  /** How long a rule granted now would live. */
  private get ruleLifetimeMs(): number {
    return typeof this.lifetime === 'number' ? this.lifetime : this.lifetime.ruleLifetimeMs;
  }

  pendingOf(userId: string): readonly PendingPermission[] {
    return this.registry.pendingOfUser(UserId.create(userId)).map((request) => this.of(request));
  }

  find(requestId: string): PendingPermission | null {
    const request = this.registry.find(requestId);

    return request?.isPending === true ? this.of(request) : null;
  }

  /** One request, as the box projects it. */
  of(request: PermissionRequest): PendingPermission {
    return pendingPermissionOf(request, this.ruleLifetimeMs);
  }
}

/** A request of a session, as the box projects it — pending or just settled. */
export function pendingPermissionOf(
  request: PermissionRequest,
  ruleLifetimeMs: number,
): PendingPermission {
  return {
    requestId: request.id,
    sessionId: request.sessionId.value,
    userId: request.userId.value,
    folder: request.projectPath,
    kind: request.interaction?.kind ?? 'permission',
    requestedAt: request.requestedAt,
    expiresAt: request.expiresAt,
    payload: requestedPayload(request, ruleLifetimeMs),
  };
}
