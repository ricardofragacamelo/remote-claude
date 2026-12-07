import { sessionAllowFor } from '@domain/permission';
import type { PermissionRequest } from '@domain/permission';
import type { SessionApproval } from '@domain/session';
import { ownerAnswer } from './owner-answer';
import type { PermissionSettlement } from './settle-permission';

/**
 * What a session's own policy answers once the rules, the read-only gate and the mode said nothing
 * (plan 32, B-27) — **before** the request is published, so a call its list approves never becomes
 * a question on a screen, and one it does not approve follows the usual way:
 *
 * - a call the list approves in advance (`auto`, D-23) is allowed, by the owner who wrote the list,
 *   and recorded once as the session's policy (`via: sessionPolicy`, S-244);
 * - in a session with nobody to ask (`rulesOnly`), it is refused at once (`via: rulesOnly`); the
 *   engine's adapter writes what the agent reads (D-26).
 *
 * Never on a request already published: answering one is a person's (S-138). That is why it is not
 * part of {@link import('./permission-auto-answer').PermissionAutoAnswer}, which a mode switched on
 * runs over the questions already on screen.
 */
export class SessionApprovalPolicy {
  constructor(private readonly settlement: PermissionSettlement) {}

  /** @returns whether the request is settled now */
  async tryAnswer(
    request: PermissionRequest,
    approval: SessionApproval,
    now: Date,
  ): Promise<boolean> {
    const approved = sessionAllowFor(approval.allow, request.tool, request.projectPath);
    if (approved !== null) {
      await this.settlement.settle(request, ownerAnswer(request, 'allow', 'sessionPolicy', now), {
        announce: true,
      });
      return true;
    }
    if (approval.policy === 'rulesOnly') {
      await this.settlement.settle(request, ownerAnswer(request, 'deny', 'rulesOnly', now), {
        announce: true,
      });
      return true;
    }
    return false;
  }
}
