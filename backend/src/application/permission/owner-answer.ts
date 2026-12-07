import type { PermissionAnswer, PermissionRequest, PermissionVia } from '@domain/permission';

/**
 * An answer nobody gave on a screen, in the owner's name (plans 23, 28, 32): `once`, automatic,
 * through [via] — what the mode, the read-only gate or the session's policy settle a request with.
 */
export function ownerAnswer(
  request: PermissionRequest,
  decision: 'allow' | 'deny',
  via: PermissionVia,
  at: Date,
  reason: string | null = null,
): PermissionAnswer {
  return {
    decision,
    reason,
    scope: 'once',
    resolvedBy: request.userId,
    resolvedFrom: null,
    auto: true,
    via,
    at,
  };
}
